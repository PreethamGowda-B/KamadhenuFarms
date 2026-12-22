import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth';
import { buildLabelQrUrl, revokeAndReplaceLabelToken } from '@/lib/shippingLabelToken';

export async function POST(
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
      select: { id: true, orderNumber: true },
    });

    if (!order) {
      return NextResponse.json(
        { success: false, message: 'Order not found' },
        { status: 404 }
      );
    }

    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      undefined;

    const { tokenRecord, rawToken } = await revokeAndReplaceLabelToken({
      orderId: order.id,
      orderNumber: order.orderNumber,
      adminEmail: admin.email,
      ipAddress,
    });

    return NextResponse.json({
      success: true,
      tokenId: tokenRecord.id,
      qrUrl: buildLabelQrUrl(rawToken, req.nextUrl.origin),
      message: 'Previous label QR code revoked and replaced with a new secure token.',
    });
  } catch (error) {
    console.error('Shipping label QR revoke error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to revoke shipping label QR token' },
      { status: 500 }
    );
  }
}
