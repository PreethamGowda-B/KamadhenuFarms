import { NextRequest, NextResponse } from 'next/server';
import { getAdminSessionFromRequest } from '@/lib/auth';
import { checkRateLimitDistributed } from '@/lib/distributedSecurity';
import { sanitizeTrackingUrl } from '@/lib/orderStateMachine';
import { computeOrderPaymentSummary, verifyLabelQrToken } from '@/lib/shippingLabelToken';

export async function GET(req: NextRequest) {
  try {
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      'unknown';

    const rate = await checkRateLimitDistributed(`qr_lookup:${ip}`, 30, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, message: 'Too many QR lookup requests. Please try again shortly.' },
        { status: 429 }
      );
    }

    const token =
      req.nextUrl.searchParams.get('t') ||
      req.nextUrl.searchParams.get('token') ||
      '';

    if (!token.trim()) {
      return NextResponse.json(
        { success: false, reason: 'MISSING', message: 'Missing shipping label QR token.' },
        { status: 400 }
      );
    }

    const verification = await verifyLabelQrToken(token);
    if (!verification.valid) {
      const status =
        verification.reason === 'REVOKED' || verification.reason === 'EXPIRED' ? 410 : 404;
      const msg =
        verification.reason === 'REVOKED'
          ? 'This shipping label QR code has been revoked.'
          : verification.reason === 'EXPIRED'
          ? 'This shipping label QR code has expired.'
          : 'Invalid or unrecognized shipping label QR code.';
      return NextResponse.json(
        { success: false, reason: verification.reason, message: msg },
        { status }
      );
    }

    const { order } = verification;
    const admin = getAdminSessionFromRequest(req);
    const paymentSummary = computeOrderPaymentSummary(order);
    const latestShipment = (order.shipments && order.shipments[0]) || null;

    // Minimal, privacy-preserving public order summary (NO address, NO mobile, NO email, NO internal IDs)
    const publicSummary = {
      orderNumber: order.orderNumber,
      orderStatus: order.orderStatus,
      dispatchStatus: latestShipment?.status || 'PENDING',
      createdAt: order.createdAt,
      items: (order.items || []).map((item: any) => ({
        productName: item.productNameSnapshot,
        weightVariant: item.weightVariant,
        quantity: item.quantity,
      })),
      paymentSummary,
      tracking: latestShipment
        ? {
            courierProvider: latestShipment.courierProvider,
            trackingNumber: latestShipment.trackingNumber || null,
            trackingUrl: sanitizeTrackingUrl(latestShipment.trackingUrl),
          }
        : null,
    };

    if (!admin) {
      return NextResponse.json({
        success: true,
        isAdmin: false,
        order: publicSummary,
      });
    }

    // Authenticated Admin view: includes full customer, address, and payment records
    return NextResponse.json({
      success: true,
      isAdmin: true,
      adminOrderUrl: `/admin/orders/${order.id}`,
      order: {
        ...publicSummary,
        id: order.id,
        customer: order.customer
          ? {
              name: order.customer.name,
              mobile: order.customer.mobile,
              email: order.customer.email,
            }
          : null,
        shippingAddress: order.shippingAddress
          ? {
              recipientName: order.shippingAddress.recipientName,
              mobileNumber: order.shippingAddress.mobileNumber,
              addressLine1: order.shippingAddress.addressLine1,
              addressLine2: order.shippingAddress.addressLine2,
              area: order.shippingAddress.area,
              city: order.shippingAddress.city,
              state: order.shippingAddress.state,
              pincode: order.shippingAddress.pincode,
              landmark: order.shippingAddress.landmark,
            }
          : null,
        payments: (order.payments || []).map((p: any) => ({
          id: p.id,
          provider: p.provider,
          paymentMethod: p.paymentMethod,
          amount: p.amount,
          status: p.status,
          referenceId: p.cashfreePaymentId || p.razorpayPaymentId || null,
          paidAt: p.paidAt,
        })),
      },
    });
  } catch (error) {
    console.error('QR lookup error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to verify shipping label QR code' },
      { status: 500 }
    );
  }
}
