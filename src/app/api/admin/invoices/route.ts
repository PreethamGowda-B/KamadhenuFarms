import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth';
import {
  allocateNextInvoiceNumber,
  calculateInvoiceTotals,
} from '@/lib/invoiceMath';

function formatSellerBankDetails(settings: any): string | null {
  if (!settings) return null;
  const parts = [
    settings.bankName ? `Bank: ${settings.bankName}` : '',
    settings.bankAccountName ? `A/C Name: ${settings.bankAccountName}` : '',
    settings.bankAccountNumber ? `A/C No: ${settings.bankAccountNumber}` : '',
    settings.bankIfsc ? `IFSC: ${settings.bankIfsc}` : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' | ') : null;
}

export async function GET(req: NextRequest) {
  try {
    const admin = getAdminSessionFromRequest(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, message: '403 Unauthorized: Admin session required' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim();
    const status = (searchParams.get('status') || '').trim().toUpperCase();
    const documentType = (searchParams.get('documentType') || '').trim().toUpperCase();
    const fromDate = searchParams.get('fromDate');
    const toDate = searchParams.get('toDate');

    const where: any = {};
    if (search) {
      where.OR = [
        { invoiceNumber: { contains: search, mode: 'insensitive' } },
        { customerName: { contains: search, mode: 'insensitive' } },
        { customerMobile: { contains: search } },
      ];
    }
    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (documentType && documentType !== 'ALL') {
      where.documentType = documentType;
    }
    if (fromDate || toDate) {
      where.invoiceDate = {};
      if (fromDate) where.invoiceDate.gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        where.invoiceDate.lte = end;
      }
    }

    const invoices = await prisma.invoice.findMany({
      where,
      include: { items: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return NextResponse.json({ success: true, invoices });
  } catch (error) {
    console.error('List invoices error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to load invoices' },
      { status: 500 }
    );
  }
}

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
    const requestedType = String(body.documentType || 'TAX_INVOICE').toUpperCase();
    const documentType =
      requestedType === 'DRAFT' || requestedType === 'ESTIMATE'
        ? requestedType
        : 'TAX_INVOICE';

    const settings = await prisma.businessSettings.findUnique({ where: { id: 1 } });
    const resolvedFssai = settings ? settings.fssaiNumber?.trim() : '21226010001201';

    // Mandatory FSSAI before final TAX_INVOICE generation
    if (documentType === 'TAX_INVOICE' && !resolvedFssai) {
      return NextResponse.json(
        {
          success: false,
          message:
            'FSSAI licence/registration number is mandatory before issuing a final Tax Invoice. Configure it in Invoice Business Settings or save as a Draft.',
        },
        { status: 400 }
      );
    }

    const customerName = String(body.customerName || '').trim();
    const customerMobile = String(body.customerMobile || '').replace(/\D/g, '').slice(-10);
    const billingAddress = String(body.billingAddress || '').trim();
    const customerCity = String(body.customerCity || '').trim();
    const customerState = String(body.customerState || '').trim();
    const customerPincode = String(body.customerPincode || '').replace(/\D/g, '');

    if (documentType !== 'DRAFT') {
      if (!customerName || customerName.length < 2) {
        return NextResponse.json(
          { success: false, message: 'Customer full name is required.' },
          { status: 400 }
        );
      }
      if (customerMobile.length !== 10) {
        return NextResponse.json(
          { success: false, message: 'A valid 10-digit customer mobile number is required.' },
          { status: 400 }
        );
      }
      if (!billingAddress) {
        return NextResponse.json(
          { success: false, message: 'Billing address is required.' },
          { status: 400 }
        );
      }
      if (!customerCity || !customerState || customerPincode.length !== 6) {
        return NextResponse.json(
          { success: false, message: 'Valid city, state, and 6-digit PIN code are required.' },
          { status: 400 }
        );
      }
    }

    const calc = calculateInvoiceTotals({
      items: body.items,
      discount: body.discount,
      deliveryCharges: body.deliveryCharges,
      taxMode: body.taxMode,
      gstRate: body.gstRate ?? settings?.defaultGstRate ?? 0,
      gstEnabled: Boolean(settings?.gstEnabled || body.gstEnabled),
      customerState: customerState || 'Karnataka',
    });

    const invoiceDate = body.invoiceDate ? new Date(body.invoiceDate) : new Date();
    const markPaidOnIssue = documentType === 'TAX_INVOICE' && body.paymentStatus === 'PAID';
    const initialStatus =
      documentType === 'TAX_INVOICE' ? (markPaidOnIssue ? 'PAID' : 'ISSUED') : 'DRAFT';
    const initialPaymentStatus = markPaidOnIssue
      ? 'PAID'
      : body.paymentStatus === 'PARTIALLY_PAID'
      ? 'PARTIALLY_PAID'
      : 'UNPAID';

    const created = await prisma.$transaction(async (tx) => {
      const invoiceNumber =
        documentType === 'TAX_INVOICE'
          ? await allocateNextInvoiceNumber(tx, 'TAX_INVOICE', invoiceDate)
          : `${documentType === 'ESTIMATE' ? 'EST' : 'DRAFT'}-${crypto
              .randomBytes(4)
              .toString('hex')
              .toUpperCase()}`;

      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          documentType: documentType as any,
          status: initialStatus as any,
          paymentStatus: initialPaymentStatus as any,
          invoiceDate,
          issuedAt: documentType === 'TAX_INVOICE' ? new Date() : null,
          paidAt: markPaidOnIssue ? new Date() : null,
          customerName: customerName || 'Draft Customer',
          customerMobile: customerMobile || '',
          customerEmail: body.customerEmail ? String(body.customerEmail).trim() : null,
          billingAddress: billingAddress || '',
          deliveryAddress: body.deliveryAddress ? String(body.deliveryAddress).trim() : null,
          customerCity: customerCity || '',
          customerState: customerState || '',
          customerPincode: customerPincode || '',
          customerGstin: body.customerGstin
            ? String(body.customerGstin).trim().toUpperCase()
            : null,
          subtotal: calc.subtotal,
          discount: calc.discount,
          deliveryCharges: calc.deliveryCharges,
          taxMode: calc.taxMode,
          gstRate: calc.gstRate,
          cgstAmount: calc.cgstAmount,
          sgstAmount: calc.sgstAmount,
          igstAmount: calc.igstAmount,
          totalTaxAmount: calc.totalTaxAmount,
          totalAmount: calc.totalAmount,
          amountInWords: calc.amountInWords,
          sellerFssai: resolvedFssai || null,
          sellerGstin: settings?.gstin || null,
          sellerEmail: settings?.businessEmail || null,
          sellerUpiId: settings?.upiId || null,
          sellerBankDetails: formatSellerBankDetails(settings),
          notes: body.notes ? String(body.notes).trim() : null,
          terms: body.terms ? String(body.terms).trim() : null,
          createdBy: admin.email,
          items: {
            create: calc.items,
          },
        },
        include: { items: { orderBy: { sortOrder: 'asc' } } },
      });

      await tx.auditLog.create({
        data: {
          adminEmail: admin.email,
          action: 'CREATE_INSTANT_INVOICE',
          details: JSON.stringify({
            invoiceId: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            documentType: invoice.documentType,
            totalAmount: invoice.totalAmount,
          }),
        },
      });

      return invoice;
    });

    return NextResponse.json({ success: true, invoice: created }, { status: 201 });
  } catch (error: any) {
    console.error('Create invoice error:', error);
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to create invoice' },
      { status: 400 }
    );
  }
}
