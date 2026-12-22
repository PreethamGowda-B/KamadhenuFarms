import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth';
import { buildLabelQrUrl, getOrCreateActiveLabelToken } from '@/lib/shippingLabelToken';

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

    const { tokenRecord, rawToken, created } = await getOrCreateActiveLabelToken({
      orderId: order.id,
      orderNumber: order.orderNumber,
      adminEmail: admin.email,
      ipAddress,
    });

    const qrUrl = buildLabelQrUrl(rawToken, req.nextUrl.origin);

    return NextResponse.json({
      success: true,
      created,
      tokenId: tokenRecord.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      qrUrl,
      expiresAt: tokenRecord.expiresAt,
    });
  } catch (error) {
    console.error('Shipping label token creation error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to prepare shipping label QR token' },
      { status: 500 }
    );
  }
}
