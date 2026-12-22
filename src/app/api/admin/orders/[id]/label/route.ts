import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth';
import { buildLabelQrUrl, deriveLabelQrToken } from '@/lib/shippingLabelToken';
import { generateShippingLabelPdf, ShippingLabelFormat } from '@/lib/shippingLabelPdf';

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
    const formatParam = (req.nextUrl.searchParams.get('format') || '4x6').toLowerCase();
    const format: ShippingLabelFormat = formatParam === 'a4' ? 'a4' : '4x6';
    const download = req.nextUrl.searchParams.get('download') === '1';

    const now = new Date();
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        customer: true,
        shippingAddress: true,
        items: true,
        payments: { orderBy: { createdAt: 'desc' } },
        shipments: { orderBy: { createdAt: 'desc' } },
        labelTokens: {
          where: {
            activeOrderId: id,
            isActive: true,
            revokedAt: null,
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
          take: 1,
        },
      },
    });

    if (!order) {
      return NextResponse.json(
        { success: false, message: 'Order not found' },
        { status: 404 }
      );
    }

    const activeToken = order.labelTokens?.[0];
    if (!activeToken) {
      return NextResponse.json(
        {
          success: false,
          message: 'No active QR token found for this order. Create a label token first.',
        },
        { status: 409 }
      );
    }

    const rawToken = deriveLabelQrToken(order.id, activeToken.tokenNonce);
    const qrUrl = buildLabelQrUrl(rawToken, req.nextUrl.origin);

    const pdfBytes = await generateShippingLabelPdf({ order, qrUrl, format });
    const filename = `KMD-Label-${order.orderNumber}-${format}.pdf`;

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${filename}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (error) {
    console.error('Shipping label PDF generation error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to generate shipping label PDF' },
      { status: 500 }
    );
  }
}
