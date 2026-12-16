import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth';
import {
  canTransitionOrderStatus,
  isOrderPaymentConfirmed,
  requiresConfirmedPaymentForOrderStatus,
} from '@/lib/orderStateMachine';
import {
  notifyCustomerOrderProcessing,
  notifyCustomerOrderPacked,
  notifyCustomerOrderDelivered,
  notifyCustomerOrderCancelled,
} from '@/lib/notifications';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = getAdminSessionFromRequest(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, message: '403 Unauthorized: Admin session required' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        customer: true,
        shippingAddress: true,
        items: true,
        payments: {
          orderBy: { createdAt: 'desc' },
        },
        shipments: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!order) {
      return NextResponse.json(
        { success: false, message: 'Order not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, order });
  } catch (error: any) {
    console.error('Admin order detail error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to fetch order details' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = getAdminSessionFromRequest(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, message: '403 Unauthorized: Admin session required' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await req.json();
    const { orderStatus, paymentStatus, notes } = body;

    const currentOrder = await prisma.order.findUnique({
      where: { id },
      include: {
        shipments: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!currentOrder) {
      return NextResponse.json(
        { success: false, message: 'Order not found' },
        { status: 404 }
      );
    }

    const isCollectingCodBalance = Boolean(
      body.action === 'COLLECT_COD_BALANCE' || body.collectCodBalance
    );

    const rawUtr = typeof body.upiReference === 'string'
      ? body.upiReference
      : typeof body.utr === 'string'
      ? body.utr
      : '';
    const cleanUtr = rawUtr.trim().replace(/\s+/g, '').toUpperCase();
    const bankVerified = body.bankVerified === true;

    if (isCollectingCodBalance) {
      if (currentOrder.paymentMethod !== 'COD' || currentOrder.codRemainingAmount <= 0) {
        return NextResponse.json(
          {
            success: false,
            message: 'Balance collection is only applicable to 50% Advance orders with a pending remaining balance.',
          },
          { status: 400 }
        );
      }
      if (currentOrder.paymentStatus === 'FULLY_PAID') {
        return NextResponse.json(
          { success: false, message: 'Remaining 50% balance has already been recorded for this order.' },
          { status: 400 }
        );
      }
      if (!isOrderPaymentConfirmed(currentOrder.paymentStatus)) {
        return NextResponse.json(
          { success: false, message: 'Cannot record remaining balance before the 50% Cashfree advance is confirmed.' },
          { status: 400 }
        );
      }
      if (!['SHIPPED', 'DELIVERED'].includes(currentOrder.orderStatus)) {
        return NextResponse.json(
          {
            success: false,
            message: 'Remaining 50% UPI balance can only be recorded after the order is SHIPPED.',
          },
          { status: 400 }
        );
      }
      const hasTracking = (currentOrder.shipments || []).some(
        (s) => Boolean(s.trackingNumber && s.trackingNumber.trim().length > 0)
      );
      if (!hasTracking) {
        return NextResponse.json(
          {
            success: false,
            message: 'Cannot record remaining balance until courier tracking information is available.',
          },
          { status: 400 }
        );
      }
      if (!bankVerified) {
        return NextResponse.json(
          {
            success: false,
            message: 'Admin must explicitly confirm that the UPI payment was independently verified in the bank/UPI account.',
          },
          { status: 400 }
        );
      }
      if (!cleanUtr || !/^[A-Z0-9_-]{6,40}$/.test(cleanUtr)) {
        return NextResponse.json(
          {
            success: false,
            message: 'Please enter a valid UPI UTR / reference number (6–40 alphanumeric characters).',
          },
          { status: 400 }
        );
      }

      const existingUtrPayment = await prisma.payment.findFirst({
        where: { cashfreePaymentId: cleanUtr },
        select: { id: true, orderId: true },
      });
      if (existingUtrPayment) {
        return NextResponse.json(
          {
            success: false,
            message: `UTR / reference ${cleanUtr} has already been used for another payment.`,
          },
          { status: 409 }
        );
      }
    }

    const VALID_PAYMENT_STATUSES = new Set([
      'PAYMENT_PENDING',
      'PAID',
      'FAILED',
      'REFUND_PENDING',
      'REFUNDED',
      'COD_ADVANCE_PENDING',
      'COD_ADVANCE_PAID',
      'COD_BALANCE_PENDING',
      'FULLY_PAID',
    ]);

    if (!isCollectingCodBalance && paymentStatus && paymentStatus !== currentOrder.paymentStatus) {
      if (!VALID_PAYMENT_STATUSES.has(paymentStatus)) {
        return NextResponse.json(
          { success: false, message: `Invalid payment status: ${paymentStatus}` },
          { status: 400 }
        );
      }

      const hasCodBalance =
        currentOrder.paymentMethod === 'COD' ||
        currentOrder.paymentMethod === 'cod' ||
        currentOrder.codRemainingAmount > 0;

      if (paymentStatus === 'FULLY_PAID') {
        if (hasCodBalance) {
          return NextResponse.json(
            {
              success: false,
              message:
                'Cannot directly set FULLY_PAID for an order with a 50% balance. Use "Record 50% UPI Balance Paid" after dispatch.',
            },
            { status: 400 }
          );
        }
        if (currentOrder.paymentStatus !== 'PAID') {
          return NextResponse.json(
            {
              success: false,
              message:
                'Cannot mark order FULLY_PAID without a verified full Cashfree payment.',
            },
            { status: 400 }
          );
        }
      }

      if (paymentStatus === 'PAID' || paymentStatus === 'COD_ADVANCE_PAID') {
        return NextResponse.json(
          {
            success: false,
            message:
              'Cannot manually mark an order as paid or advance-paid. Payments must be verified through Cashfree.',
          },
          { status: 400 }
        );
      }

      if (
        paymentStatus === 'COD_BALANCE_PENDING' &&
        !isOrderPaymentConfirmed(currentOrder.paymentStatus)
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              'Cannot set COD_BALANCE_PENDING before the 50% advance payment is confirmed.',
          },
          { status: 400 }
        );
      }

      if (
        (paymentStatus === 'REFUND_PENDING' || paymentStatus === 'REFUNDED') &&
        !isOrderPaymentConfirmed(currentOrder.paymentStatus) &&
        currentOrder.paymentStatus !== 'REFUND_PENDING'
      ) {
        return NextResponse.json(
          {
            success: false,
            message: `Cannot mark order ${paymentStatus} when payment status is ${currentOrder.paymentStatus}.`,
          },
          { status: 400 }
        );
      }
    }

    const updateData: any = {};
    if (orderStatus) updateData.orderStatus = orderStatus;
    if (paymentStatus) updateData.paymentStatus = paymentStatus;
    if (notes !== undefined) updateData.notes = notes;

    // Support marking COD balance as collected
    if (isCollectingCodBalance) {
      updateData.paymentStatus = 'FULLY_PAID';
      updateData.codBalanceCollectedAt = new Date();
      updateData.codBalanceCollectedBy = admin.email;
      if (body.markDelivered) {
        updateData.orderStatus = 'DELIVERED';
      }
    }

    const targetOrderStatus = updateData.orderStatus || currentOrder.orderStatus;
    const effectivePaymentStatus = updateData.paymentStatus || currentOrder.paymentStatus;

    if (targetOrderStatus !== currentOrder.orderStatus) {
      const transition = canTransitionOrderStatus(
        currentOrder.orderStatus,
        targetOrderStatus
      );
      if (!transition.allowed) {
        return NextResponse.json(
          { success: false, message: transition.reason || 'Invalid order status transition' },
          { status: 400 }
        );
      }

      if (
        requiresConfirmedPaymentForOrderStatus(targetOrderStatus) &&
        !isOrderPaymentConfirmed(effectivePaymentStatus)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: `Cannot move order to ${targetOrderStatus} while payment status is ${effectivePaymentStatus}.`,
          },
          { status: 400 }
        );
      }
    }

    let codAlreadyCollectedRace = false;
    let duplicateUtrRace = false;
    const updatedOrder = await prisma.$transaction(async (tx) => {
      if (isCollectingCodBalance && currentOrder.codRemainingAmount > 0) {
        const duplicateUtrInTx = await tx.payment.findFirst({
          where: { cashfreePaymentId: cleanUtr },
          select: { id: true },
        });
        if (duplicateUtrInTx) {
          duplicateUtrRace = true;
          return null;
        }

        const claim = await tx.order.updateMany({
          where: {
            id,
            paymentStatus: { in: ['COD_ADVANCE_PAID', 'COD_BALANCE_PENDING'] },
          },
          data: {
            paymentStatus: 'FULLY_PAID',
            codBalanceCollectedAt: updateData.codBalanceCollectedAt,
            codBalanceCollectedBy: admin.email,
          },
        });
        if (claim.count === 0) {
          codAlreadyCollectedRace = true;
          return null;
        }

        const verifiedAtIso = new Date().toISOString();
        await tx.payment.create({
          data: {
            orderId: id,
            provider: 'DIRECT_UPI',
            cashfreeOrderId: `UPI-BAL-${currentOrder.orderNumber}`,
            cashfreePaymentId: cleanUtr,
            amount: currentOrder.codRemainingAmount,
            currency: 'INR',
            status: 'PAID',
            paymentMethod: 'UPI_AFTER_DISPATCH',
            paidAt: new Date(),
            rawResponse: JSON.stringify({
              utr: cleanUtr,
              verifiedBy: admin.email,
              bankVerified: true,
              verifiedAt: verifiedAtIso,
              source: 'admin_manual_upi_verification',
            }),
          },
        });
      }

      const updated = await tx.order.update({
        where: { id },
        data: updateData,
        include: {
          customer: true,
          shippingAddress: true,
          items: true,
          payments: true,
          shipments: true,
        },
      });

      await tx.auditLog.create({
        data: {
          adminEmail: admin.email,
          action: isCollectingCodBalance
            ? 'RECORD_UPI_BALANCE_PAYMENT'
            : paymentStatus && paymentStatus !== currentOrder.paymentStatus
            ? 'UPDATE_ECOMMERCE_PAYMENT_STATUS'
            : 'UPDATE_ECOMMERCE_ORDER_STATUS',
          details: JSON.stringify({
            orderId: id,
            orderNumber: currentOrder.orderNumber,
            oldStatus: currentOrder.orderStatus,
            newStatus: targetOrderStatus,
            oldPaymentStatus: currentOrder.paymentStatus,
            newPaymentStatus: effectivePaymentStatus,
            ...(isCollectingCodBalance
              ? {
                  provider: 'DIRECT_UPI',
                  paymentMethod: 'UPI_AFTER_DISPATCH',
                  utr: cleanUtr,
                  bankVerified: true,
                  amount: currentOrder.codRemainingAmount,
                }
              : {}),
            notes,
          }),
        },
      });

      return updated;
    });

    if (duplicateUtrRace) {
      return NextResponse.json(
        { success: false, message: `UTR / reference ${cleanUtr} has already been used for another payment.` },
        { status: 409 }
      );
    }

    if (codAlreadyCollectedRace || !updatedOrder) {
      return NextResponse.json(
        { success: false, message: 'Remaining 50% balance has already been recorded for this order.' },
        { status: 400 }
      );
    }

    // Customer Lifecycle Push Notification triggers on status changes (awaited cleanly so Vercel does not freeze early)
    const newEffectiveStatus = updateData.orderStatus || orderStatus;
    if (newEffectiveStatus && newEffectiveStatus !== currentOrder.orderStatus) {
      if (newEffectiveStatus === 'PROCESSING') {
        await notifyCustomerOrderProcessing(updatedOrder as any).catch((e) =>
          console.warn('Customer push notice:', e)
        );
      } else if (newEffectiveStatus === 'PACKED') {
        await notifyCustomerOrderPacked(updatedOrder as any).catch((e) =>
          console.warn('Customer push notice:', e)
        );
      } else if (newEffectiveStatus === 'DELIVERED') {
        await notifyCustomerOrderDelivered(updatedOrder as any).catch((e) =>
          console.warn('Customer push notice:', e)
        );
      } else if (newEffectiveStatus === 'CANCELLED') {
        await notifyCustomerOrderCancelled(updatedOrder as any).catch((e) =>
          console.warn('Customer push notice:', e)
        );
      }
    }

    return NextResponse.json({ success: true, order: updatedOrder });
  } catch (error: any) {
    console.error('Admin order update error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to update order status' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = getAdminSessionFromRequest(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, message: '403 Unauthorized: Admin session required' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const order = await prisma.order.findUnique({
      where: { id },
      select: { id: true, orderNumber: true, paymentStatus: true, orderStatus: true },
    });

    if (!order) {
      return NextResponse.json(
        { success: false, message: 'Order not found' },
        { status: 404 }
      );
    }

    const ipAddress = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
      || req.headers.get('x-real-ip')?.trim()
      || undefined;

    await prisma.$transaction(async (tx) => {
      // These models keep a plain order ID rather than a Prisma relation, so
      // remove their test-order records explicitly before deleting the order.
      await tx.notificationDeliveryLog.deleteMany({ where: { orderId: id } });
      await tx.referralReward.deleteMany({ where: { sourceOrderId: id } });
      await tx.adminNotification.deleteMany({ where: { link: `/admin/orders/${id}` } });

      // OrderItem, Payment, Shipment, and ReferralUsage are removed by their
      // database-level cascade rules. Customers and saved addresses are retained.
      await tx.order.delete({ where: { id } });

      await tx.auditLog.create({
        data: {
          adminEmail: admin.email,
          action: 'DELETE_ECOMMERCE_ORDER',
          details: JSON.stringify({
            orderId: order.id,
            orderNumber: order.orderNumber,
            paymentStatus: order.paymentStatus,
            orderStatus: order.orderStatus,
            reason: 'Deleted by administrator from the online orders list',
          }),
          ipAddress,
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: `Order ${order.orderNumber} was permanently deleted.`,
    });
  } catch (error: any) {
    console.error('Admin order delete error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to delete order' },
      { status: 500 }
    );
  }
}
