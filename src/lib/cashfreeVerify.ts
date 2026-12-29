import { prisma } from '@/lib/prisma';
import { after } from 'next/server';
import {
  CashfreePaymentEntity,
  CashfreeOrderResponse,
  getCashfreeOrder,
  getCashfreeOrderPayments,
  matchesCashfreeOrder,
} from '@/lib/cashfree';
import { settleCashfreePaymentAtomic } from '@/lib/orderPaymentSettlement';
import { isOrderPaymentConfirmed } from '@/lib/orderStateMachine';
import {
  notifyAdminNewOrder,
  notifyCustomerOrderConfirmed,
  notifyCustomerPaymentFailed,
} from '@/lib/notifications';

export type CashfreeVerificationOutcome =
  | {
      outcome: 'PAID';
      alreadyConfirmed: boolean;
      order: any;
      successfulPayment?: CashfreePaymentEntity;
      newlySettled?: boolean;
    }
  | {
      outcome: 'PENDING';
      order: any;
      message: string;
      // An explicitly ACTIVE, matching original session with no recorded attempts.
      // Never use this as authority to create a replacement order.
      resumableSession?: CashfreeOrderResponse;
      terminationRequested?: boolean;
    }
  | {
      outcome: 'CANCELLED';
      order: any;
      message: string;
      unpaidOrder?: CashfreeOrderResponse;
    }
  | {
      outcome: 'FAILED';
      order: any;
      message: string;
      unpaidOrder?: CashfreeOrderResponse;
    }
  | {
      outcome: 'TAMPER_MISMATCH';
      order: any;
      message: string;
    };

const PAYMENT_STATUS_UNKNOWN = 'Payment confirmation is temporarily unavailable. If your account was debited, do not pay again. Check payment status or contact support.';

function pendingVerification(order: any): CashfreeVerificationOutcome {
  return { outcome: 'PENDING', order, message: PAYMENT_STATUS_UNKNOWN };
}

async function notifyAfterResponse(work: () => Promise<void>): Promise<void> {
  try { after(work); } catch { await work(); }
}

function getPaymentTimestamp(payment: CashfreePaymentEntity): number {
  const raw = payment.payment_completion_time || payment.payment_time || '';
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? ts : 0;
}

/**
 * Authoritatively verifies an order's payment status against Cashfree's server-side APIs
 * and atomically settles confirmed payments. Never trusts client redirect parameters.
 */
export async function verifyCashfreeOrderStatus(order: any): Promise<CashfreeVerificationOutcome> {
  if (isOrderPaymentConfirmed(order.paymentStatus)) {
    return {
      outcome: 'PAID',
      alreadyConfirmed: true,
      order,
    };
  }

  try {
  const targetOrderId = order.cashfreeOrderId || order.orderNumber;
  const cfPaymentsRaw = await getCashfreeOrderPayments(targetOrderId);
  if (!Array.isArray(cfPaymentsRaw)) return pendingVerification(order);
  const cfPayments = cfPaymentsRaw;

  const successfulPayment = cfPayments.find((p) => p.payment_status === 'SUCCESS');

  if (successfulPayment) {
    const isCod = order.paymentMethod === 'COD';
    const expectedChargedAmount = isCod ? order.advanceAmount : order.total;

    let methodDescription = 'ONLINE';
    if (
      typeof successfulPayment.payment_method === 'object' &&
      successfulPayment.payment_method !== null
    ) {
      const methodKeys = Object.keys(successfulPayment.payment_method);
      if (methodKeys.length > 0) methodDescription = methodKeys[0].toUpperCase();
    }

    const completedAt = successfulPayment.payment_completion_time
      ? new Date(successfulPayment.payment_completion_time)
      : new Date();

    const settlement = await settleCashfreePaymentAtomic({
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      customerName: order.customer?.name,
      orderTotal: order.total,
      expectedAmount: expectedChargedAmount,
      expectedCurrency: order.currency || 'INR',
      isCod,
      referralCode: order.referralCode,
      discount: order.discount,
      currentOrderStatus: order.orderStatus,
      cashfreeOrderId: targetOrderId,
      cfPaymentId: String(successfulPayment.cf_payment_id),
      paidAmount: Number(successfulPayment.payment_amount),
      paidCurrency: successfulPayment.payment_currency || 'INR',
      paymentMethodDescription: methodDescription,
      paidAt: completedAt,
      rawPayload: successfulPayment,
      source: 'checkout_verify',
    });

    if (settlement.currencyMismatch || settlement.amountMismatch) {
      console.error(
        `🚨 [Payment Tampering Detected] Order ${order.orderNumber}: Expected ₹${expectedChargedAmount} ${order.currency}, Received ${successfulPayment.payment_amount} ${successfulPayment.payment_currency}`
      );
      return {
        outcome: 'TAMPER_MISMATCH',
        order,
        message: 'Security error: Paid amount or currency does not match authoritative order total.',
      };
    }

    const updatedOrder = settlement.updatedOrder || order;
    if (!isOrderPaymentConfirmed(updatedOrder.paymentStatus)) return pendingVerification(order);

    if (!settlement.alreadyPaid) {
      const orderWithDetails = {
        ...updatedOrder,
        customer: order.customer,
        shippingAddress: order.shippingAddress,
        items: order.items,
      };
      await notifyAfterResponse(async () => {
        await Promise.allSettled([
          notifyAdminNewOrder(orderWithDetails as any),
          notifyCustomerOrderConfirmed(orderWithDetails as any),
        ]);
      });
    }

    return {
      outcome: 'PAID',
      alreadyConfirmed: Boolean(settlement.alreadyPaid),
      order: updatedOrder,
      successfulPayment,
      newlySettled: !settlement.alreadyPaid,
    };
  }

  // Check if any payment attempt is actively pending confirmation from the bank
  const pendingPayment = cfPayments.find((p) => p.payment_status === 'PENDING');
  if (pendingPayment) {
    return {
      outcome: 'PENDING',
      order,
      message:
        'Payment is currently pending confirmation from bank. Please wait or check your bank app.',
    };
  }

  // Sort non-success attempts most-recent first so a retry attempt overrides older attempts
  const sortedAttempts = [...cfPayments].sort(
    (a, b) => getPaymentTimestamp(b) - getPaymentTimestamp(a)
  );
  const latestAttempt = sortedAttempts[0];
  // A stale/empty payment list or an unreachable gateway is not proof of failure.
  const cfOrder = await getCashfreeOrder(targetOrderId);
  const cfOrderStatus = cfOrder?.order_status;
  // Unknown attempt statuses, even older attempts, must not authorize a replacement.
  if (cfPayments.some(p => !['FAILED', 'USER_DROPPED', 'CANCELLED'].includes(p.payment_status))) return pendingVerification(order);
  if (cfOrderStatus === 'TERMINATION_REQUESTED' && matchesCashfreeOrder(cfOrder, targetOrderId,
    order.paymentMethod === 'COD' ? order.advanceAmount : order.total, order.currency || 'INR')) {
    return { outcome: 'PENDING', order, terminationRequested: true,
      message: 'Cashfree is closing your previous payment session. Wait for confirmation before paying again.' };
  }
  if (!cfOrderStatus || !['ACTIVE', 'EXPIRED', 'TERMINATED'].includes(cfOrderStatus)) {
    return pendingVerification(order);
  }
  if (!latestAttempt && cfOrderStatus === 'ACTIVE') {
    const expectedAmount = order.paymentMethod === 'COD' ? order.advanceAmount : order.total;
    const expiresAt = cfOrder.order_expiry_time ? Date.parse(cfOrder.order_expiry_time) : null;
    if (order.orderStatus === 'NEW' &&
        ['PAYMENT_PENDING', 'COD_ADVANCE_PENDING'].includes(order.paymentStatus) &&
        typeof cfOrder.payment_session_id === 'string' && cfOrder.payment_session_id.trim() &&
        cfOrder.order_id === targetOrderId &&
        Number.isFinite(Number(expectedAmount)) && Number(expectedAmount) > 0 &&
        Math.round(Number(cfOrder.order_amount) * 100) === Math.round(Number(expectedAmount) * 100) &&
        cfOrder.order_currency === (order.currency || 'INR') &&
        (expiresAt === null || (Number.isFinite(expiresAt) && expiresAt > Date.now()))) {
      // A second, fresh verification is required on the user's explicit resume click.
      // Reopen only this exact gateway session; don't label an unknown payment failed.
      return {
        outcome: 'PENDING',
        order,
        message: 'Cashfree has no recorded payment attempt for this active order. You can continue the same payment session if your account was not debited.',
        resumableSession: cfOrder,
      };
    }
    return pendingVerification(order);
  }
  if (latestAttempt && !['FAILED', 'USER_DROPPED', 'CANCELLED'].includes(latestAttempt.payment_status)) return pendingVerification(order);
  if (latestAttempt && latestAttempt.payment_status === 'FAILED') {
    const failedClaim = await prisma.order.updateMany({
      where: {
        id: order.id,
        paymentStatus: { in: ['PAYMENT_PENDING', 'COD_ADVANCE_PENDING'] },
      },
      data: { paymentStatus: 'FAILED' },
    });

    if (failedClaim.count === 0) {
      const current = await prisma.order.findUnique({ where: { id: order.id } });
      if (current && isOrderPaymentConfirmed(current.paymentStatus)) {
        return { outcome: 'PAID', alreadyConfirmed: true, order: { ...order, ...current } };
      }
      if (!current || current.paymentStatus !== 'FAILED') return pendingVerification(order);
    }
    if (failedClaim.count > 0) {
      const firstName = order.customer?.name
        ? String(order.customer.name).trim().split(' ')[0]
        : 'Customer';

      await prisma.adminNotification
        .upsert({
          where: { dedupKey: `PAYMENT_FAILED:${order.orderNumber}` },
          update: {},
          create: {
            title: `Payment Failed: ${order.orderNumber}`,
            message: `${firstName}'s payment attempt of ₹${order.total} (${order.orderNumber}) failed.`,
            type: 'PAYMENT_FAILED',
            link: `/admin/orders/${order.id}`,
            dedupKey: `PAYMENT_FAILED:${order.orderNumber}`,
          },
        })
        .catch((e) => console.warn('Failed to record admin payment failed notification:', e));

      await notifyAfterResponse(async () => { await notifyCustomerPaymentFailed(order).catch(e => console.warn('Customer failed payment notice error:', e)); });
    }

    return {
      outcome: 'FAILED',
      order,
      unpaidOrder: cfOrder,
      message:
        'Cashfree reports this attempt failed. If money was debited, do not pay again; check payment status or contact support.',
    };
  }

  // Only an explicit dropped/cancelled attempt or terminal unpaid order can be retried.
  return {
    outcome: 'CANCELLED',
    order,
    unpaidOrder: cfOrder,
    message: 'Cashfree reports this attempt was cancelled. If money was debited, do not pay again; check payment status or contact support.',
  };
  } catch (error) {
    console.error('Cashfree verification temporarily unavailable:', error);
    return pendingVerification(order);
  }
}
