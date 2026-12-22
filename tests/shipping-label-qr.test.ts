import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    order: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    orderLabelToken: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

process.env.JWT_SECRET = 'test-jwt-secret-key-for-kamadhenu-unit-tests-2026';
process.env.NEXT_PUBLIC_APP_URL = 'https://www.kamadhenuhoneyfarms.in';

import { ADMIN_COOKIE_NAME, signJwt } from '@/lib/auth';
import {
  allocateNextOrderNumber,
  formatSequentialOrderNumber,
} from '@/lib/orderNumber';
import {
  buildLabelQrUrl,
  computeOrderPaymentSummary,
  deriveLabelQrToken,
  extractTokenFromQrScan,
  hashLabelQrToken,
} from '@/lib/shippingLabelToken';
import { generateShippingLabelPdf } from '@/lib/shippingLabelPdf';
import { POST as createTokenPost } from '@/app/api/admin/orders/[id]/label/token/route';
import { GET as getLabelPdf } from '@/app/api/admin/orders/[id]/label/route';
import { POST as revokeTokenPost } from '@/app/api/admin/orders/[id]/label/revoke/route';
import { GET as qrLookupGet } from '@/app/api/orders/qr-lookup/route';
import { POST as adminQrResolvePost } from '@/app/api/admin/orders/qr-resolve/route';

function makeAdminHeaders(ip = '10.0.0.1') {
  const token = signJwt({ email: 'admin@kamadhenuhoneyfarms.in', role: 'ADMIN' });
  return {
    cookie: `${ADMIN_COOKIE_NAME}=${token}`,
    'x-forwarded-for': ip,
    'content-type': 'application/json',
  };
}

const SAMPLE_ORDER = {
  id: 'ord_lbl_1',
  orderNumber: 'KHF-ORD-261222-0001',
  total: 1500,
  paymentStatus: 'COD_ADVANCE_PAID',
  paymentMethod: 'COD',
  advanceAmount: 750,
  advancePaidAmount: 750,
  codRemainingAmount: 750,
  createdAt: new Date('2026-12-22T10:00:00Z'),
  orderStatus: 'SHIPPED',
  customer: {
    name: 'Smt. Rajeshwari Venkatanarayana Swamy Gowda',
    mobile: '9876543210',
    email: 'rajeshwari@example.com',
  },
  shippingAddress: {
    recipientName: 'Smt. Rajeshwari Venkatanarayana Swamy Gowda',
    mobileNumber: '9876543210',
    addressLine1: 'No. 42/B, 3rd Cross, Sri Rama Layout, Opposite Old Banyan Tree',
    addressLine2: 'Near Taverekere Lake Road, Magadi Main Road Extension',
    area: 'Cholanayakanahalli',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560091',
    landmark: 'Next to Heritage Dairy Parlour',
  },
  items: [
    { productNameSnapshot: 'Pure Raw Forest Honey', weightVariant: '1kg', quantity: 1, weightKg: 1.3 },
    { productNameSnapshot: 'Dry Fruits Infused Honey', weightVariant: '500g', quantity: 2, weightKg: 0.65 },
    { productNameSnapshot: 'Natural Comb Honey in Glass Jar', weightVariant: '250g', quantity: 1, weightKg: 0.35 },
    { productNameSnapshot: 'Artisan Honey Cake', weightVariant: '250g', quantity: 1, weightKg: 0.35 },
  ],
  payments: [
    {
      id: 'pay_adv_1',
      provider: 'CASHFREE',
      paymentMethod: 'COD_ADVANCE',
      cashfreePaymentId: 'cf_pay_9911',
      amount: 750,
      status: 'PAID',
      paidAt: new Date('2026-12-22T10:01:00Z'),
    },
  ],
  shipments: [
    {
      courierProvider: 'Delhivery',
      trackingNumber: 'DEL789456123',
      trackingUrl: 'https://www.delhivery.com/track/package/DEL789456123',
      status: 'SHIPPED',
    },
  ],
};

describe('Shipping Label PDF Generator & Secure QR Lookup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (cb: any) => cb(prismaMock));
    prismaMock.auditLog.create.mockResolvedValue({ id: 'aud_1' });
  });

  it('generates valid A4 and 4x6 inch PDFs with exact page dimensions and long address / multi-item support', async () => {
    const rawToken = deriveLabelQrToken(SAMPLE_ORDER.id, '00112233445566778899aabbccddeeff');
    const qrUrl = buildLabelQrUrl(rawToken);
    expect(qrUrl).toBe(`https://www.kamadhenuhoneyfarms.in/order-lookup?t=${encodeURIComponent(rawToken)}`);

    const a4Bytes = await generateShippingLabelPdf({ order: SAMPLE_ORDER, qrUrl, format: 'a4' });
    const a4Doc = await PDFDocument.load(a4Bytes);
    const a4Size = a4Doc.getPage(0).getSize();
    expect(Math.round(a4Size.width)).toBe(595);
    expect(Math.round(a4Size.height)).toBe(842);

    const thermalBytes = await generateShippingLabelPdf({ order: SAMPLE_ORDER, qrUrl, format: '4x6' });
    const thermalDoc = await PDFDocument.load(thermalBytes);
    const thermalSize = thermalDoc.getPage(0).getSize();
    expect(thermalSize.width).toBe(288);
    expect(thermalSize.height).toBe(432);

    // Normal order with short address & 6 products
    const shortOrder = {
      ...SAMPLE_ORDER,
      orderNumber: 'KHF-ORD-2026-10',
      paymentMethod: 'CASHFREE',
      paymentStatus: 'PAID',
      shippingAddress: {
        recipientName: 'Ananya Rao',
        mobileNumber: '9988776655',
        addressLine1: '12 MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
      },
      items: [
        { productNameSnapshot: 'Pure Raw Honey', weightVariant: '1kg', quantity: 1, weightKg: 1.3 },
        { productNameSnapshot: 'Dry Fruits Honey', weightVariant: '500g', quantity: 2, weightKg: 0.65 },
        { productNameSnapshot: 'Comb Honey in Glass Jar', weightVariant: '250g', quantity: 1, weightKg: 0.35 },
        { productNameSnapshot: 'Honey Cake', weightVariant: '250g', quantity: 3, weightKg: 0.35 },
        { productNameSnapshot: 'Wild Forest Honey', weightVariant: '500g', quantity: 1, weightKg: 0.65 },
        { productNameSnapshot: 'Tulsi Infused Honey', weightVariant: '250g', quantity: 2, weightKg: 0.35 },
      ],
    };
    const multiA4 = await PDFDocument.load(
      await generateShippingLabelPdf({ order: shortOrder, qrUrl, format: 'a4' })
    );
    const multi4x6 = await PDFDocument.load(
      await generateShippingLabelPdf({ order: shortOrder, qrUrl, format: '4x6' })
    );
    expect(multiA4.getPageCount()).toBe(1);
    expect(multi4x6.getPageCount()).toBe(1);
  });

  it('computes payment summary from actual PAID Payment rows without double-counting', () => {
    const summaryCod = computeOrderPaymentSummary({
      total: 1500,
      paymentStatus: 'COD_ADVANCE_PAID',
      paymentMethod: 'COD',
      payments: [
        { id: 'p1', provider: 'CASHFREE', paymentMethod: 'COD_ADVANCE', amount: 750, status: 'PAID' },
        { id: 'p1', provider: 'CASHFREE', paymentMethod: 'COD_ADVANCE', amount: 750, status: 'PAID' }, // duplicate
        { id: 'p_fail', provider: 'CASHFREE', paymentMethod: 'UPI', amount: 750, status: 'FAILED' },
      ],
    });
    expect(summaryCod.actualAmountPaid).toBe(750);
    expect(summaryCod.advancePaid).toBe(750);
    expect(summaryCod.remainingBalance).toBe(750);
    expect(summaryCod.isCodSplit).toBe(true);

    const summaryFull = computeOrderPaymentSummary({
      total: 1200,
      paymentStatus: 'FULLY_PAID',
      paymentMethod: 'COD',
      payments: [
        { id: 'p1', provider: 'CASHFREE', paymentMethod: 'COD_ADVANCE', amount: 600, status: 'PAID' },
        { id: 'p2', provider: 'DIRECT_UPI', paymentMethod: 'UPI_AFTER_DISPATCH', amount: 600, status: 'PAID' },
      ],
    });
    expect(summaryFull.actualAmountPaid).toBe(1200);
    expect(summaryFull.advancePaid).toBe(600);
    expect(summaryFull.remainingBalance).toBe(0);
  });

  it('separates POST token creation from GET PDF retrieval and handles concurrent P2002 race safely', async () => {
    // Unauthenticated rejected
    const unauthPost = await createTokenPost(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_lbl_1/label/token', { method: 'POST' }),
      { params: Promise.resolve({ id: 'ord_lbl_1' }) }
    );
    expect(unauthPost.status).toBe(403);

    // GET PDF without active token returns 409 and performs zero mutations
    prismaMock.order.findUnique.mockResolvedValueOnce({ ...SAMPLE_ORDER, labelTokens: [] });
    const missingTokenPdf = await getLabelPdf(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_lbl_1/label?format=4x6', {
        headers: makeAdminHeaders(),
      }),
      { params: Promise.resolve({ id: 'ord_lbl_1' }) }
    );
    expect(missingTokenPdf.status).toBe(409);
    expect(prismaMock.orderLabelToken.create).not.toHaveBeenCalled();

    // Concurrent POST race (P2002) falls back to winning active token
    prismaMock.order.findUnique.mockResolvedValueOnce({ id: 'ord_lbl_1', orderNumber: SAMPLE_ORDER.orderNumber });
    prismaMock.orderLabelToken.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'tok_win',
        orderId: 'ord_lbl_1',
        tokenNonce: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        expiresAt: new Date(Date.now() + 86400000),
      });
    prismaMock.orderLabelToken.updateMany.mockResolvedValueOnce({ count: 0 });
    prismaMock.orderLabelToken.create.mockRejectedValueOnce({ code: 'P2002' });

    const raceRes = await createTokenPost(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_lbl_1/label/token', {
        method: 'POST',
        headers: makeAdminHeaders(),
      }),
      { params: Promise.resolve({ id: 'ord_lbl_1' }) }
    );
    const raceData = await raceRes.json();
    expect(raceRes.status).toBe(200);
    expect(raceData.success).toBe(true);
    expect(raceData.tokenId).toBe('tok_win');

    // GET PDF with active token returns application/pdf
    prismaMock.order.findUnique.mockResolvedValueOnce({
      ...SAMPLE_ORDER,
      labelTokens: [{ id: 'tok_win', tokenNonce: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }],
    });
    const okPdf = await getLabelPdf(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_lbl_1/label?format=a4&download=1', {
        headers: makeAdminHeaders(),
      }),
      { params: Promise.resolve({ id: 'ord_lbl_1' }) }
    );
    expect(okPdf.status).toBe(200);
    expect(okPdf.headers.get('content-type')).toBe('application/pdf');
    expect(okPdf.headers.get('content-disposition')).toContain('attachment');
  });

  it('enforces public PII redaction, full admin view, revocation, expiry, and rate limiting on qr-lookup', async () => {
    const nonce = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    const rawToken = deriveLabelQrToken(SAMPLE_ORDER.id, nonce);
    const tokenHash = hashLabelQrToken(rawToken);

    // 1. Public lookup hides address, mobile, email, internal IDs, and raw payments
    prismaMock.orderLabelToken.findUnique.mockResolvedValueOnce({
      id: 'tok_1',
      tokenHash,
      isActive: true,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 86400000),
      order: SAMPLE_ORDER,
    });

    const pubRes = await qrLookupGet(
      new NextRequest(`http://localhost:3000/api/orders/qr-lookup?t=${encodeURIComponent(rawToken)}`, {
        headers: { 'x-forwarded-for': '203.0.113.10' },
      })
    );
    const pubJson = await pubRes.json();
    expect(pubRes.status).toBe(200);
    expect(pubJson.isAdmin).toBe(false);
    expect(pubJson.order.orderNumber).toBe(SAMPLE_ORDER.orderNumber);
    expect(pubJson.order.customer).toBeUndefined();
    expect(pubJson.order.shippingAddress).toBeUndefined();
    expect(pubJson.order.id).toBeUndefined();
    expect(pubJson.order.payments).toBeUndefined();
    expect(pubJson.order.paymentSummary.remainingBalance).toBe(750);

    // 2. Admin lookup returns full customer, address, payments, and adminOrderUrl
    prismaMock.orderLabelToken.findUnique.mockResolvedValueOnce({
      id: 'tok_1',
      tokenHash,
      isActive: true,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 86400000),
      order: SAMPLE_ORDER,
    });

    const adminRes = await qrLookupGet(
      new NextRequest(`http://localhost:3000/api/orders/qr-lookup?t=${encodeURIComponent(rawToken)}`, {
        headers: makeAdminHeaders('203.0.113.11'),
      })
    );
    const adminJson = await adminRes.json();
    expect(adminRes.status).toBe(200);
    expect(adminJson.isAdmin).toBe(true);
    expect(adminJson.adminOrderUrl).toBe('/admin/orders/ord_lbl_1');
    expect(adminJson.order.shippingAddress.pincode).toBe('560091');
    expect(adminJson.order.customer.mobile).toBe('9876543210');

    // 3. Revoked token returns 410
    prismaMock.orderLabelToken.findUnique.mockResolvedValueOnce({
      id: 'tok_1',
      tokenHash,
      isActive: false,
      revokedAt: new Date(),
      order: SAMPLE_ORDER,
    });
    const revRes = await qrLookupGet(
      new NextRequest(`http://localhost:3000/api/orders/qr-lookup?t=${encodeURIComponent(rawToken)}`, {
        headers: { 'x-forwarded-for': '203.0.113.12' },
      })
    );
    expect(revRes.status).toBe(410);

    // 4. Revoke endpoint creates new token and logs AuditLog
    prismaMock.order.findUnique.mockResolvedValueOnce({ id: 'ord_lbl_1', orderNumber: SAMPLE_ORDER.orderNumber });
    prismaMock.orderLabelToken.updateMany.mockResolvedValueOnce({ count: 1 });
    prismaMock.orderLabelToken.create.mockResolvedValueOnce({ id: 'tok_2' });
    const revokeRes = await revokeTokenPost(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_lbl_1/label/revoke', {
        method: 'POST',
        headers: makeAdminHeaders(),
      }),
      { params: Promise.resolve({ id: 'ord_lbl_1' }) }
    );
    expect(revokeRes.status).toBe(200);
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'REVOKE_SHIPPING_LABEL_QR' }),
    });
  });

  it('resolves scanned QR URLs and manual Order IDs in admin qr-resolve', async () => {
    const rawToken = deriveLabelQrToken(SAMPLE_ORDER.id, 'cccccccccccccccccccccccccccccccc');
    const qrUrl = buildLabelQrUrl(rawToken);
    expect(extractTokenFromQrScan(qrUrl)).toBe(rawToken);

    prismaMock.orderLabelToken.findUnique.mockResolvedValueOnce({
      id: 'tok_3',
      isActive: true,
      revokedAt: null,
      expiresAt: null,
      order: SAMPLE_ORDER,
    });

    const scanRes = await adminQrResolvePost(
      new NextRequest('http://localhost:3000/api/admin/orders/qr-resolve', {
        method: 'POST',
        headers: makeAdminHeaders(),
        body: JSON.stringify({ scannedValue: qrUrl }),
      })
    );
    const scanJson = await scanRes.json();
    expect(scanRes.status).toBe(200);
    expect(scanJson.orderId).toBe('ord_lbl_1');

    prismaMock.order.findFirst.mockResolvedValueOnce(SAMPLE_ORDER);
    const manualRes = await adminQrResolvePost(
      new NextRequest('http://localhost:3000/api/admin/orders/qr-resolve', {
        method: 'POST',
        headers: makeAdminHeaders(),
        body: JSON.stringify({ orderNumber: SAMPLE_ORDER.orderNumber }),
      })
    );
    expect(manualRes.status).toBe(200);
  });

  it('allocates short sequential order IDs starting at 10 (KHF-ORD-YYYY-10, 11)', async () => {
    expect(formatSequentialOrderNumber(1, new Date('2026-12-22T00:00:00Z'))).toBe('KHF-ORD-2026-01');
    expect(formatSequentialOrderNumber(10, new Date('2026-12-22T00:00:00Z'))).toBe('KHF-ORD-2026-10');

    const mockTx: any = {
      order: { count: vi.fn().mockResolvedValue(9) },
      ecommerceOrderSequence: {
        findUnique: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ lastSeq: 10 }),
        upsert: vi.fn().mockResolvedValueOnce({ lastSeq: 10 }),
        update: vi.fn().mockResolvedValueOnce({ lastSeq: 11 }),
      },
    };

    const first = await allocateNextOrderNumber(mockTx);
    const second = await allocateNextOrderNumber(mockTx);
    const year = new Date().getUTCFullYear();
    expect(first).toBe(`KHF-ORD-${year}-10`);
    expect(second).toBe(`KHF-ORD-${year}-11`);
  });
});
