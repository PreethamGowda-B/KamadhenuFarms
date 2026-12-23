import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth';
import { generateInstantInvoicePdf } from '@/lib/instantInvoicePdf';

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
    const download = req.nextUrl.searchParams.get('download') === '1';

    const [invoice, settings] = await Promise.all([
      prisma.invoice.findUnique({
        where: { id },
        include: { items: { orderBy: { sortOrder: 'asc' } } },
      }),
      prisma.businessSettings.findUnique({ where: { id: 1 } }),
    ]);

    if (!invoice) {
      return NextResponse.json({ success: false, message: 'Invoice not found' }, { status: 404 });
    }

    const pdfBytes = await generateInstantInvoicePdf({ invoice, settings });
    const safeFileName = `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]+/g, '-')}.pdf`;

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${safeFileName}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (error) {
    console.error('Generate instant invoice PDF error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to generate invoice PDF' },
      { status: 500 }
    );
  }
}
