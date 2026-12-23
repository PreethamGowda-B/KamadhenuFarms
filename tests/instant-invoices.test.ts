import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    businessSettings: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    invoiceSequence: {
      upsert: vi.fn(),
    },
    invoice: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    invoiceItem: {
      deleteMany: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

process.env.JWT_SECRET = 'test-jwt-secret-key-for-kamadhenu-unit-tests-2026';

import { ADMIN_COOKIE_NAME, signJwt } from '@/lib/auth';
import {
  allocateNextInvoiceNumber,
  amountToIndianWords,
  calculateInvoiceTotals,
  formatInvoiceNumber,
  getIndianFinancialYear,
} from '@/lib/invoiceMath';
import { generateInstantInvoicePdf } from '@/lib/instantInvoicePdf';
import { POST as createInvoicePost, GET as listInvoicesGet } from '@/app/api/admin/invoices/route';
import { PATCH as patchInvoice } from '@/app/api/admin/invoices/[id]/route';
import { GET as getInvoicePdf } from '@/app/api/admin/invoices/[id]/pdf/route';

function makeAdminHeaders() {
  const token = signJwt({ email: 'admin@kamadhenuhoneyfarms.in', role: 'ADMIN' });
  return {
    cookie: `${ADMIN_COOKIE_NAME}=${token}`,
    'content-type': 'application/json',
  };
}

describe('KMD Farms Instant Invoice Generator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (cb: any) => cb(prismaMock));
    prismaMock.auditLog.create.mockResolvedValue({ id: 'aud_inv_1' });
  });

  it('calculates bulk 14 kg x Rs.449 = Rs.6,286, multiple rows, discount, delivery, and amount in words', () => {
    const bulk = calculateInvoiceTotals({
      items: [
        {
          productName: 'Pure Raw Honey',
          description: '14 kg bulk harvest',
          quantity: 14,
          unit: 'kg',
          unitPrice: 449,
        },
      ],
      gstEnabled: false,
    });
    expect(bulk.subtotal).toBe(6286);
    expect(bulk.totalAmount).toBe(6286);
    expect(bulk.totalTaxAmount).toBe(0);
    expect(bulk.amountInWords).toBe('Rupees Six Thousand Two Hundred Eighty Six Only');

    const multi = calculateInvoiceTotals({
      items: [
        { productName: 'Pure Raw Honey', quantity: 14, unit: 'kg', unitPrice: 449 },
        { productName: 'Dry Fruits Honey', quantity: 2, unit: 'boxes', unitPrice: 699 },
      ],
      discount: 184,
      deliveryCharges: 100,
      gstEnabled: false,
    });
    expect(multi.subtotal).toBe(7684);
    expect(multi.totalAmount).toBe(7600);
    expect(amountToIndianWords(125400.5)).toBe(
      'Rupees One Lakh Twenty Five Thousand Four Hundred and Fifty Paise Only'
    );

    const gramCalc = calculateInvoiceTotals({
      items: [
        { productName: 'Pure Raw Honey', quantity: 14, unit: 'kg', unitPrice: 499 },
        { productName: 'Honey Cake', quantity: 500, unit: 'gram', unitPrice: 449 },
        { productName: 'Dry Fruits Honey', quantity: 250, unit: 'gram', unitPrice: 700 },
      ],
      gstEnabled: false,
    });
    expect(gramCalc.items[0].lineTotal).toBe(6986);
    expect(gramCalc.items[1].lineTotal).toBe(224.5);
    expect(gramCalc.items[2].lineTotal).toBe(175);
    expect(gramCalc.subtotal).toBe(7385.5);
    expect(gramCalc.totalAmount).toBe(7385.5);
  });

  it('computes GST-exclusive, GST-inclusive, intra-state CGST/SGST, and inter-state IGST accurately', () => {
    const intraExcl = calculateInvoiceTotals({
      items: [{ productName: 'Pure Raw Honey', quantity: 10, unit: 'kg', unitPrice: 400 }],
      taxMode: 'EXCLUSIVE',
      gstRate: 5,
      gstEnabled: true,
      customerState: 'Karnataka',
    });
    expect(intraExcl.totalTaxAmount).toBe(200);
    expect(intraExcl.cgstAmount).toBe(100);
    expect(intraExcl.sgstAmount).toBe(100);
    expect(intraExcl.igstAmount).toBe(0);
    expect(intraExcl.totalAmount).toBe(4200);

    const interIncl = calculateInvoiceTotals({
      items: [{ productName: 'Honeycomb Jar', quantity: 1, unit: 'pieces', unitPrice: 1050 }],
      taxMode: 'INCLUSIVE',
      gstRate: 5,
      gstEnabled: true,
      customerState: 'Maharashtra',
    });
    expect(interIncl.totalAmount).toBe(1050);
    expect(interIncl.totalTaxAmount).toBe(50);
    expect(interIncl.igstAmount).toBe(50);
    expect(interIncl.cgstAmount).toBe(0);
  });

  it('allocates sequential FY invoice numbers without duplicates', async () => {
    expect(getIndianFinancialYear(new Date('2026-12-23T00:00:00Z'))).toBe('2026-27');
    expect(getIndianFinancialYear(new Date('2027-02-15T00:00:00Z'))).toBe('2026-27');
    expect(formatInvoiceNumber('2026-27', 1)).toBe('KMD/2026-27/001');
    expect(formatInvoiceNumber('2026-27', 2, 'CREDIT_NOTE')).toBe('KMD/CN/2026-27/002');

    const txMock = {
      invoiceSequence: {
        upsert: vi
          .fn()
          .mockResolvedValueOnce({ lastSeq: 1 })
          .mockResolvedValueOnce({ lastSeq: 2 }),
      },
    };
    expect(await allocateNextInvoiceNumber(txMock, 'TAX_INVOICE', new Date('2026-12-23T00:00:00Z'))).toBe(
      'KMD/2026-27/001'
    );
    expect(await allocateNextInvoiceNumber(txMock, 'TAX_INVOICE', new Date('2026-12-23T00:00:00Z'))).toBe(
      'KMD/2026-27/002'
    );
  });

  it('enforces admin RBAC, mandatory FSSAI & customer validation, and blocks silent edits of issued invoices', async () => {
    // 1. Unauthenticated access rejected
    const unauthRes = await listInvoicesGet(
      new NextRequest('http://localhost:3000/api/admin/invoices')
    );
    expect(unauthRes.status).toBe(403);

    // 2. Missing FSSAI blocks final TAX_INVOICE
    prismaMock.businessSettings.findUnique.mockResolvedValueOnce({
      id: 1,
      fssaiNumber: null,
      gstEnabled: false,
    });
    const noFssaiRes = await createInvoicePost(
      new NextRequest('http://localhost:3000/api/admin/invoices', {
        method: 'POST',
        headers: makeAdminHeaders(),
        body: JSON.stringify({
          documentType: 'TAX_INVOICE',
          customerName: 'Ramesh',
          customerMobile: '9876543210',
          billingAddress: 'MG Road',
          customerCity: 'Bengaluru',
          customerState: 'Karnataka',
          customerPincode: '560001',
          items: [{ productName: 'Pure Raw Honey', quantity: 14, unit: 'kg', unitPrice: 449 }],
        }),
      })
    );
    expect(noFssaiRes.status).toBe(400);

    // 3. Draft allowed even without FSSAI or complete customer fields
    prismaMock.businessSettings.findUnique.mockResolvedValueOnce({ id: 1, fssaiNumber: null });
    prismaMock.invoice.create.mockResolvedValueOnce({
      id: 'inv_draft_1',
      invoiceNumber: 'DRAFT-1234',
      documentType: 'DRAFT',
      totalAmount: 6286,
      items: [],
    });
    const draftRes = await createInvoicePost(
      new NextRequest('http://localhost:3000/api/admin/invoices', {
        method: 'POST',
        headers: makeAdminHeaders(),
        body: JSON.stringify({
          documentType: 'DRAFT',
          customerName: 'Incomplete Draft',
          items: [{ productName: 'Pure Raw Honey', quantity: 14, unit: 'kg', unitPrice: 449 }],
        }),
      })
    );
    expect(draftRes.status).toBe(201);

    // 4. Missing customer info rejected for TAX_INVOICE when FSSAI is present
    prismaMock.businessSettings.findUnique.mockResolvedValueOnce({
      id: 1,
      fssaiNumber: '11223344556677',
      gstEnabled: false,
    });
    const missingCustRes = await createInvoicePost(
      new NextRequest('http://localhost:3000/api/admin/invoices', {
        method: 'POST',
        headers: makeAdminHeaders(),
        body: JSON.stringify({
          documentType: 'TAX_INVOICE',
          customerName: '',
          items: [{ productName: 'Pure Raw Honey', quantity: 14, unit: 'kg', unitPrice: 449 }],
        }),
      })
    );
    expect(missingCustRes.status).toBe(400);

    // 5. Active issued TAX_INVOICE can be edited by admin (preserving invoiceNumber + AuditLog), while CANCELLED/VOID cannot
    prismaMock.businessSettings.findUnique.mockResolvedValueOnce({
      id: 1,
      fssaiNumber: '21226010001201',
      gstEnabled: false,
    });
    prismaMock.invoice.findUnique.mockResolvedValueOnce({
      id: 'inv_tax_1',
      invoiceNumber: 'KMD/2026-27/001',
      documentType: 'TAX_INVOICE',
      status: 'ISSUED',
      customerName: 'Ramesh',
      customerMobile: '9876543210',
      billingAddress: 'MG Road',
      customerCity: 'Bengaluru',
      customerState: 'Karnataka',
      customerPincode: '560001',
      subtotal: 6286,
      discount: 0,
      deliveryCharges: 0,
      taxMode: 'NONE',
      gstRate: 0,
      totalAmount: 6286,
      items: [{ productName: 'Pure Raw Honey', quantity: 14, unit: 'kg', unitPrice: 449 }],
    });
    prismaMock.invoiceItem.deleteMany.mockResolvedValueOnce({ count: 1 });
    prismaMock.invoice.update.mockResolvedValueOnce({
      id: 'inv_tax_1',
      invoiceNumber: 'KMD/2026-27/001',
      documentType: 'TAX_INVOICE',
      status: 'ISSUED',
      totalAmount: 5786,
      items: [],
    });
    const editIssuedRes = await patchInvoice(
      new NextRequest('http://localhost:3000/api/admin/invoices/inv_tax_1', {
        method: 'PATCH',
        headers: makeAdminHeaders(),
        body: JSON.stringify({ action: 'EDIT', discount: 500 }),
      }),
      { params: Promise.resolve({ id: 'inv_tax_1' }) }
    );
    expect(editIssuedRes.status).toBe(200);
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'UPDATE_ISSUED_INVOICE' }),
    });

    // Cancelled invoice cannot be edited
    prismaMock.invoice.findUnique.mockResolvedValueOnce({
      id: 'inv_tax_canc',
      invoiceNumber: 'KMD/2026-27/002',
      documentType: 'TAX_INVOICE',
      status: 'CANCELLED',
      items: [],
    });
    const editCancelledRes = await patchInvoice(
      new NextRequest('http://localhost:3000/api/admin/invoices/inv_tax_canc', {
        method: 'PATCH',
        headers: makeAdminHeaders(),
        body: JSON.stringify({ action: 'EDIT', discount: 100 }),
      }),
      { params: Promise.resolve({ id: 'inv_tax_canc' }) }
    );
    expect(editCancelledRes.status).toBe(400);
  });

  it('generates valid A4 PDF invoice and serves it via GET /api/admin/invoices/[id]/pdf', async () => {
    const sampleInvoice = {
      id: 'inv_pdf_1',
      invoiceNumber: 'KMD/2026-27/001',
      documentType: 'TAX_INVOICE',
      status: 'PAID',
      paymentStatus: 'PAID',
      invoiceDate: new Date('2026-12-23T00:00:00Z'),
      customerName: 'Bulk Mart Bengaluru',
      customerMobile: '9876543210',
      customerEmail: 'accounts@bulkmart.in',
      billingAddress: '45 Industrial Area, Peenya',
      deliveryAddress: null,
      customerCity: 'Bengaluru',
      customerState: 'Karnataka',
      customerPincode: '560058',
      customerGstin: '29ABCDE1234F1Z5',
      subtotal: 6286,
      discount: 0,
      deliveryCharges: 0,
      taxMode: 'NONE',
      gstRate: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalTaxAmount: 0,
      totalAmount: 6286,
      amountInWords: 'Rupees Six Thousand Two Hundred Eighty Six Only',
      sellerFssai: '11223344556677',
      sellerUpiId: 'kamadhenu@upi',
      items: [
        {
          productName: 'Pure Raw Honey',
          description: '14 kg bulk order',
          quantity: 14,
          unit: 'kg',
          unitPrice: 449,
          lineTotal: 6286,
        },
      ],
    };

    const pdfBytes = await generateInstantInvoicePdf({
      invoice: sampleInvoice,
      settings: {
        businessName: 'KAMADHENU HONEY FARMS',
        brandName: 'KMD Farms',
        fssaiNumber: '11223344556677',
      },
    });
    const doc = await PDFDocument.load(pdfBytes);
    const size = doc.getPage(0).getSize();
    expect(Math.round(size.width)).toBe(595);
    expect(Math.round(size.height)).toBe(842);

    prismaMock.invoice.findUnique.mockResolvedValueOnce(sampleInvoice);
    prismaMock.businessSettings.findUnique.mockResolvedValueOnce({
      fssaiNumber: '11223344556677',
    });
    const pdfRes = await getInvoicePdf(
      new NextRequest('http://localhost:3000/api/admin/invoices/inv_pdf_1/pdf?download=1', {
        headers: makeAdminHeaders(),
      }),
      { params: Promise.resolve({ id: 'inv_pdf_1' }) }
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get('content-type')).toBe('application/pdf');
    expect(pdfRes.headers.get('content-disposition')).toContain('KMD-2026-27-001.pdf');

    // Scenario 2 & 3: Multiple products + long customer address + discount & delivery
    const multiLongPdf = await PDFDocument.load(
      await generateInstantInvoicePdf({
        invoice: {
          ...sampleInvoice,
          invoiceNumber: 'KMD/2026-27/002',
          billingAddress:
            'No. 88/14, 4th Floor, Sri Venkateshwara Commercial Complex, Opposite Old Post Office Road, Magadi Main Road',
          deliveryAddress:
            'Godown #3, Kaveri Industrial Estate, Near Peenya 2nd Stage Metro Station, Outer Ring Road',
          discount: 250,
          deliveryCharges: 150,
          items: [
            { productName: 'Pure Raw Honey', description: 'Raw forest batch', quantity: 10, unit: 'kg', unitPrice: 449, lineTotal: 4490 },
            { productName: 'Dry Fruits Honey', description: 'Almonds, cashews & walnuts', quantity: 4, unit: 'boxes', unitPrice: 699, lineTotal: 2796 },
            { productName: 'Honeycomb Jar', description: 'Natural comb in glass jar', quantity: 6, unit: 'pieces', unitPrice: 749, lineTotal: 4494 },
            { productName: 'Honey Cake', description: 'Fresh hive honeycomb', quantity: 2, unit: 'pieces', unitPrice: 1199, lineTotal: 2398 },
          ],
        },
        settings: { businessName: 'KAMADHENU HONEY FARMS', brandName: 'KMD Farms', fssaiNumber: '21226010001201' },
      })
    );
    expect(multiLongPdf.getPageCount()).toBe(1);

    // Scenario 4: Large bulk order with 18 rows -> continues smoothly to page 2
    const bulkRows = Array.from({ length: 18 }, (_, idx) => ({
      productName: `Pure Raw Honey Batch #${idx + 1}`,
      description: 'Export-grade unpasteurized harvest lot',
      quantity: 5,
      unit: 'kg',
      unitPrice: 449,
      lineTotal: 2245,
    }));
    const multiPagePdf = await PDFDocument.load(
      await generateInstantInvoicePdf({
        invoice: {
          ...sampleInvoice,
          invoiceNumber: 'KMD/2026-27/003',
          subtotal: 40410,
          totalAmount: 40410,
          items: bulkRows,
        },
        settings: { businessName: 'KAMADHENU HONEY FARMS', brandName: 'KMD Farms', fssaiNumber: '21226010001201' },
      })
    );
    expect(multiPagePdf.getPageCount()).toBeGreaterThanOrEqual(2);
  });
});
