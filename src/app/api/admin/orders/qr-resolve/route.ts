import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth';
import {
  computeOrderPaymentSummary,
  extractTokenFromQrScan,
  verifyLabelQrToken,
} from '@/lib/shippingLabelToken';

export async function POST(req: NextRequest) {
  try {
    const admin = getAdminSessionFromRequest(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, message: '403 Unauthorized: Admin session required' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const scannedValue = typeof body?.scannedValue === 'string' ? body.scannedValue.trim() : '';
    const manualOrderNumber = typeof body?.orderNumber === 'string' ? body.orderNumber.trim() : '';

    if (scannedValue) {
      const token = extractTokenFromQrScan(scannedValue);
      if (!token) {
        return NextResponse.json(
          { success: false, reason: 'INVALID', message: 'Scanned QR code is not a valid KMD Farms label.' },
          { status: 400 }
        );
      }

      const verification = await verifyLabelQrToken(token);
      if (!verification.valid) {
        const status =
          verification.reason === 'REVOKED' || verification.reason === 'EXPIRED' ? 410 : 404;
        return NextResponse.json(
          {
            success: false,
            reason: verification.reason,
            message:
              verification.reason === 'REVOKED'
                ? 'This shipping label QR code has been revoked.'
                : verification.reason === 'EXPIRED'
                ? 'This shipping label QR code has expired.'
                : 'Invalid or unrecognized shipping label QR code.',
          },
          { status }
        );
      }

      const { order } = verification;
      return NextResponse.json({
        success: true,
        orderId: order.id,
        orderNumber: order.orderNumber,
        adminOrderUrl: `/admin/orders/${order.id}`,
        paymentSummary: computeOrderPaymentSummary(order),
        order,
      });
    }

    if (manualOrderNumber) {
      const order = await prisma.order.findFirst({
        where: {
          orderNumber: { equals: manualOrderNumber, mode: 'insensitive' },
        },
        include: {
          customer: true,
          shippingAddress: true,
          items: true,
          payments: { orderBy: { createdAt: 'desc' } },
          shipments: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!order) {
        return NextResponse.json(
          { success: false, message: `No order found matching "${manualOrderNumber}".` },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        orderId: order.id,
        orderNumber: order.orderNumber,
        adminOrderUrl: `/admin/orders/${order.id}`,
        paymentSummary: computeOrderPaymentSummary(order),
        order,
      });
    }

    return NextResponse.json(
      { success: false, message: 'Provide a scanned QR value or an Order ID to look up.' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Admin QR resolve error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to resolve order from QR / Order ID' },
      { status: 500 }
    );
  }
}
