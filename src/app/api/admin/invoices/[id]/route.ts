import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth';
import {
  allocateNextInvoiceNumber,
  amountToIndianWords,
  calculateInvoiceTotals,
} from '@/lib/invoiceMath';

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
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });

    if (!invoice) {
      return NextResponse.json({ success: false, message: 'Invoice not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, invoice });
  } catch (error) {
    console.error('Get invoice error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to load invoice' },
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
    const action = String(body.action || 'EDIT').toUpperCase();

    const existing = await prisma.invoice.findUnique({
      where: { id },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });

    if (!existing) {
      return NextResponse.json({ success: false, message: 'Invoice not found' }, { status: 404 });
    }

    if (action === 'MARK_PAID') {
      if (existing.status === 'CANCELLED' || existing.status === 'VOID') {
        return NextResponse.json(
          { success: false, message: 'Cannot mark a cancelled or voided invoice as paid.' },
          { status: 400 }
        );
      }
      if (existing.documentType === 'DRAFT' || existing.documentType === 'ESTIMATE') {
        return NextResponse.json(
          { success: false, message: 'Finalize the draft/estimate to a Tax Invoice before marking as paid.' },
          { status: 400 }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const inv = await tx.invoice.update({
          where: { id },
          data: {
            paymentStatus: 'PAID',
            status: 'PAID',
            paidAt: new Date(),
            updatedBy: admin.email,
          },
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        });
        await tx.auditLog.create({
          data: {
            adminEmail: admin.email,
            action: 'MARK_INVOICE_PAID',
            details: JSON.stringify({ invoiceId: id, invoiceNumber: inv.invoiceNumber }),
          },
        });
        return inv;
      });

      return NextResponse.json({ success: true, invoice: updated });
    }

    if (action === 'CANCEL' || action === 'VOID' || action === 'CREDIT_NOTE') {
      if (existing.status === 'CANCELLED' || existing.status === 'VOID') {
        return NextResponse.json(
          { success: false, message: 'Invoice is already cancelled/voided.' },
          { status: 400 }
        );
      }

      const cancelReason =
        typeof body.cancelReason === 'string' && body.cancelReason.trim()
          ? body.cancelReason.trim()
          : action === 'CREDIT_NOTE'
          ? 'Credit note issued against original invoice'
          : 'Cancelled by administrator';

      const result = await prisma.$transaction(async (tx) => {
        const nextStatus = action === 'VOID' ? 'VOID' : 'CANCELLED';
        const updated = await tx.invoice.update({
          where: { id },
          data: {
            status: nextStatus as any,
            cancelledAt: new Date(),
            cancelReason,
            paymentStatus:
              existing.paymentStatus === 'PAID' ? 'REFUNDED' : existing.paymentStatus,
            updatedBy: admin.email,
          },
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        });

        let creditNote = null;
        if (action === 'CREDIT_NOTE' && existing.documentType === 'TAX_INVOICE') {
          const cnNumber = await allocateNextInvoiceNumber(tx, 'CREDIT_NOTE');
          creditNote = await tx.invoice.create({
            data: {
              invoiceNumber: cnNumber,
              documentType: 'CREDIT_NOTE',
              status: 'ISSUED',
              paymentStatus: 'REFUNDED',
              parentInvoiceId: existing.id,
              issuedAt: new Date(),
              customerName: existing.customerName,
              customerMobile: existing.customerMobile,
              customerEmail: existing.customerEmail,
              billingAddress: existing.billingAddress,
              deliveryAddress: existing.deliveryAddress,
              customerCity: existing.customerCity,
              customerState: existing.customerState,
              customerPincode: existing.customerPincode,
              customerGstin: existing.customerGstin,
              subtotal: existing.subtotal,
              discount: existing.discount,
              deliveryCharges: existing.deliveryCharges,
              taxMode: existing.taxMode,
              gstRate: existing.gstRate,
              cgstAmount: existing.cgstAmount,
              sgstAmount: existing.sgstAmount,
              igstAmount: existing.igstAmount,
              totalTaxAmount: existing.totalTaxAmount,
              totalAmount: existing.totalAmount,
              amountInWords: amountToIndianWords(existing.totalAmount),
              sellerFssai: existing.sellerFssai,
              sellerGstin: existing.sellerGstin,
              sellerEmail: existing.sellerEmail,
              sellerUpiId: existing.sellerUpiId,
              sellerBankDetails: existing.sellerBankDetails,
              notes: `Credit Note for ${existing.invoiceNumber}: ${cancelReason}`,
              createdBy: admin.email,
              items: {
                create: existing.items.map((it) => ({
                  productName: it.productName,
                  description: it.description,
                  quantity: it.quantity,
                  unit: it.unit,
                  unitPrice: it.unitPrice,
                  lineTotal: it.lineTotal,
                  sortOrder: it.sortOrder,
                })),
              },
            },
          });
        }

        await tx.auditLog.create({
          data: {
            adminEmail: admin.email,
            action: creditNote ? 'ISSUE_INVOICE_CREDIT_NOTE' : 'CANCEL_INVOICE',
            details: JSON.stringify({
              invoiceId: id,
              invoiceNumber: existing.invoiceNumber,
              cancelReason,
              creditNoteNumber: creditNote?.invoiceNumber || null,
            }),
          },
        });

        return { updated, creditNote };
      });

      return NextResponse.json({
        success: true,
        invoice: result.updated,
        creditNote: result.creditNote,
      });
    }

    // Block editing cancelled/voided invoices or credit notes; allow authorized admin edits on active invoices/drafts with audit trail
    if (
      existing.documentType === 'CREDIT_NOTE' ||
      existing.status === 'CANCELLED' ||
      existing.status === 'VOID'
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Cancelled, voided, or credit-note invoices cannot be edited.',
        },
        { status: 400 }
      );
    }

    const isAlreadyIssuedTaxInvoice = existing.documentType === 'TAX_INVOICE';
    const requestedType = String(body.documentType || existing.documentType).toUpperCase();
    const targetDocType = isAlreadyIssuedTaxInvoice
      ? 'TAX_INVOICE'
      : requestedType === 'TAX_INVOICE'
      ? 'TAX_INVOICE'
      : requestedType === 'ESTIMATE'
      ? 'ESTIMATE'
      : 'DRAFT';

    const settings = await prisma.businessSettings.findUnique({ where: { id: 1 } });
    const resolvedFssai = settings ? settings.fssaiNumber?.trim() : '21226010001201';
    if (targetDocType === 'TAX_INVOICE' && !resolvedFssai) {
      return NextResponse.json(
        {
          success: false,
          message:
            'FSSAI licence/registration number is mandatory before issuing a final Tax Invoice.',
        },
        { status: 400 }
      );
    }

    const customerName = String(body.customerName ?? existing.customerName).trim();
    const customerMobile = String(body.customerMobile ?? existing.customerMobile)
      .replace(/\D/g, '')
      .slice(-10);
    const billingAddress = String(body.billingAddress ?? existing.billingAddress).trim();
    const customerCity = String(body.customerCity ?? existing.customerCity).trim();
    const customerState = String(body.customerState ?? existing.customerState).trim();
    const customerPincode = String(body.customerPincode ?? existing.customerPincode).replace(
      /\D/g,
      ''
    );

    if (targetDocType !== 'DRAFT') {
      if (!customerName || customerMobile.length !== 10 || !billingAddress || !customerCity || !customerState || customerPincode.length !== 6) {
        return NextResponse.json(
          {
            success: false,
            message:
              'Complete customer name, 10-digit mobile, billing address, city, state, and 6-digit PIN code are required.',
          },
          { status: 400 }
        );
      }
    }

    const calc = calculateInvoiceTotals({
      items: body.items || existing.items,
      discount: body.discount ?? existing.discount,
      deliveryCharges: body.deliveryCharges ?? existing.deliveryCharges,
      taxMode: body.taxMode ?? existing.taxMode,
      gstRate: body.gstRate ?? existing.gstRate,
      gstEnabled: Boolean(settings?.gstEnabled || body.gstEnabled),
      customerState: customerState || 'Karnataka',
    });

    const updated = await prisma.$transaction(async (tx) => {
      const nextNumber =
        targetDocType === 'TAX_INVOICE' && !isAlreadyIssuedTaxInvoice
          ? await allocateNextInvoiceNumber(tx, 'TAX_INVOICE')
          : existing.invoiceNumber;

      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });

      const inv = await tx.invoice.update({
        where: { id },
        data: {
          invoiceNumber: nextNumber,
          documentType: targetDocType as any,
          status: isAlreadyIssuedTaxInvoice
            ? existing.status
            : targetDocType === 'TAX_INVOICE'
            ? 'ISSUED'
            : 'DRAFT',
          issuedAt: isAlreadyIssuedTaxInvoice
            ? existing.issuedAt
            : targetDocType === 'TAX_INVOICE'
            ? new Date()
            : null,
          customerName,
          customerMobile,
          customerEmail:
            body.customerEmail !== undefined
              ? body.customerEmail
                ? String(body.customerEmail).trim()
                : null
              : existing.customerEmail,
          billingAddress,
          deliveryAddress:
            body.deliveryAddress !== undefined
              ? body.deliveryAddress
                ? String(body.deliveryAddress).trim()
                : null
              : existing.deliveryAddress,
          customerCity,
          customerState,
          customerPincode,
          customerGstin:
            body.customerGstin !== undefined
              ? body.customerGstin
                ? String(body.customerGstin).trim().toUpperCase()
                : null
              : existing.customerGstin,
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
          sellerFssai: resolvedFssai || existing.sellerFssai,
          sellerGstin: settings?.gstin || existing.sellerGstin,
          sellerEmail: settings?.businessEmail || existing.sellerEmail,
          sellerUpiId: settings?.upiId || existing.sellerUpiId,
          notes:
            body.notes !== undefined
              ? body.notes
                ? String(body.notes).trim()
                : null
              : existing.notes,
          updatedBy: admin.email,
          items: {
            create: calc.items,
          },
        },
        include: { items: { orderBy: { sortOrder: 'asc' } } },
      });

      await tx.auditLog.create({
        data: {
          adminEmail: admin.email,
          action: isAlreadyIssuedTaxInvoice
            ? 'UPDATE_ISSUED_INVOICE'
            : targetDocType === 'TAX_INVOICE'
            ? 'ISSUE_DRAFT_INVOICE'
            : 'UPDATE_DRAFT_INVOICE',
          details: JSON.stringify({
            invoiceId: id,
            invoiceNumber: inv.invoiceNumber,
            previousTotal: existing.totalAmount,
            totalAmount: inv.totalAmount,
          }),
        },
      });

      return inv;
    });

    return NextResponse.json({ success: true, invoice: updated });
  } catch (error: any) {
    console.error('Update invoice error:', error);
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to update invoice' },
      { status: 400 }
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
    const existing = await prisma.invoice.findUnique({
      where: { id },
      select: { id: true, invoiceNumber: true, documentType: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, message: 'Invoice not found' }, { status: 404 });
    }

    if (existing.documentType === 'TAX_INVOICE' || existing.documentType === 'CREDIT_NOTE') {
      return NextResponse.json(
        { success: false, message: 'Finalized Tax Invoices cannot be deleted. Cancel or void instead.' },
        { status: 400 }
      );
    }

    await prisma.invoice.delete({ where: { id } });
    return NextResponse.json({ success: true, message: 'Draft deleted.' });
  } catch (error) {
    console.error('Delete draft invoice error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to delete draft' },
      { status: 500 }
    );
  }
}
