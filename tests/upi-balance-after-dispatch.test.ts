import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    order: {
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    payment: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('@/lib/notifications', () => ({
  notifyCustomerOrderProcessing: vi.fn(async () => {}),
  notifyCustomerOrderPacked: vi.fn(async () => {}),
  notifyCustomerOrderDelivered: vi.fn(async () => {}),
  notifyCustomerOrderCancelled: vi.fn(async () => {}),
}));

process.env.JWT_SECRET = 'test-jwt-secret-key-for-kamadhenu-unit-tests-2026';

import { ADMIN_COOKIE_NAME, signJwt } from '@/lib/auth';
import { PATCH as adminOrderPatch } from '@/app/api/admin/orders/[id]/route';

function makeAdminPatchRequest(id: string, body: Record<string, unknown>) {
  const token = signJwt({ email: 'admin@kamadhenuhoneyfarms.in', role: 'ADMIN' });
  return new NextRequest(`http://localhost:3000/api/admin/orders/${id}`, {
    method: 'PATCH',
    headers: {
      cookie: `${ADMIN_COOKIE_NAME}=${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

describe('50% Advance + 50% Direct UPI After Dispatch Workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (cb: any) => cb(prismaMock));
    prismaMock.payment.findFirst.mockResolvedValue(null);
    prismaMock.order.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.payment.create.mockResolvedValue({ id: 'pay_upi_1' });
    prismaMock.auditLog.create.mockResolvedValue({ id: 'audit_1' });
  });

  it('records 50% UPI balance after SHIPPED + tracking, keeps order SHIPPED, and uses DB amount', async () => {
    prismaMock.order.findUnique.mockResolvedValue({
      id: 'ord_1',
      orderNumber: 'KHF-1001',
      paymentMethod: 'COD',
      paymentStatus: 'COD_ADVANCE_PAID',
      orderStatus: 'SHIPPED',
      total: 1000,
      advanceAmount: 500,
      advancePaidAmount: 500,
      codRemainingAmount: 500,
      shipments: [{ trackingNumber: 'DEL123456', courierProvider: 'Delhivery' }],
    });

    prismaMock.order.update.mockResolvedValue({
      id: 'ord_1',
      orderNumber: 'KHF-1001',
      paymentMethod: 'COD',
      paymentStatus: 'FULLY_PAID',
      orderStatus: 'SHIPPED',
      codRemainingAmount: 500,
    });

    const req = makeAdminPatchRequest('ord_1', {
      action: 'COLLECT_COD_BALANCE',
      markDelivered: false,
      upiReference: '  utr4321987654  ',
      bankVerified: true,
      amount: 1, // Attempted client tamper amount should be ignored
    });

    const res = await adminOrderPatch(req, { params: Promise.resolve({ id: 'ord_1' }) });
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.order.paymentStatus).toBe('FULLY_PAID');
    expect(data.order.orderStatus).toBe('SHIPPED');

    expect(prismaMock.payment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        orderId: 'ord_1',
        provider: 'DIRECT_UPI',
        paymentMethod: 'UPI_AFTER_DISPATCH',
        cashfreeOrderId: 'UPI-BAL-KHF-1001',
        cashfreePaymentId: 'UTR4321987654',
        amount: 500, // From DB codRemainingAmount, not client body
        status: 'PAID',
      }),
    });

    const createdPaymentPayload = prismaMock.payment.create.mock.calls[0][0].data;
    expect(JSON.parse(createdPaymentPayload.rawResponse)).toMatchObject({
      utr: 'UTR4321987654',
      verifiedBy: 'admin@kamadhenuhoneyfarms.in',
      bankVerified: true,
    });

    expect(prismaMock.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({ orderStatus: 'DELIVERED' }),
      })
    );

    expect(prismaMock.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'RECORD_UPI_BALANCE_PAYMENT',
        adminEmail: 'admin@kamadhenuhoneyfarms.in',
      }),
    });
  });

  it('allows later transition from SHIPPED to DELIVERED after FULLY_PAID', async () => {
    prismaMock.order.findUnique.mockResolvedValue({
      id: 'ord_1',
      orderNumber: 'KHF-1001',
      paymentMethod: 'COD',
      paymentStatus: 'FULLY_PAID',
      orderStatus: 'SHIPPED',
      shipments: [{ trackingNumber: 'DEL123456' }],
    });
    prismaMock.order.update.mockResolvedValue({
      id: 'ord_1',
      orderNumber: 'KHF-1001',
      paymentStatus: 'FULLY_PAID',
      orderStatus: 'DELIVERED',
    });

    const req = makeAdminPatchRequest('ord_1', { orderStatus: 'DELIVERED' });
    const res = await adminOrderPatch(req, { params: Promise.resolve({ id: 'ord_1' }) });
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.order.orderStatus).toBe('DELIVERED');
  });

  it('rejects balance collection before dispatch (CONFIRMED / PACKED) or without tracking', async () => {
    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord_2',
      orderNumber: 'KHF-1002',
      paymentMethod: 'COD',
      paymentStatus: 'COD_ADVANCE_PAID',
      orderStatus: 'PACKED',
      codRemainingAmount: 450,
      shipments: [],
    });

    const resBeforeShip = await adminOrderPatch(
      makeAdminPatchRequest('ord_2', {
        action: 'COLLECT_COD_BALANCE',
        markDelivered: false,
        upiReference: 'UTR11112222',
        bankVerified: true,
      }),
      { params: Promise.resolve({ id: 'ord_2' }) }
    );
    expect(resBeforeShip.status).toBe(400);

    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord_2',
      orderNumber: 'KHF-1002',
      paymentMethod: 'COD',
      paymentStatus: 'COD_ADVANCE_PAID',
      orderStatus: 'SHIPPED',
      codRemainingAmount: 450,
      shipments: [{ trackingNumber: '' }],
    });

    const resNoTracking = await adminOrderPatch(
      makeAdminPatchRequest('ord_2', {
        action: 'COLLECT_COD_BALANCE',
        markDelivered: false,
        upiReference: 'UTR11112222',
        bankVerified: true,
      }),
      { params: Promise.resolve({ id: 'ord_2' }) }
    );
    expect(resNoTracking.status).toBe(400);
  });

  it('rejects unverified UPI payment (bankVerified: false) and invalid UTR', async () => {
    prismaMock.order.findUnique.mockResolvedValue({
      id: 'ord_3',
      orderNumber: 'KHF-1003',
      paymentMethod: 'COD',
      paymentStatus: 'COD_ADVANCE_PAID',
      orderStatus: 'SHIPPED',
      codRemainingAmount: 500,
      shipments: [{ trackingNumber: 'DEL999' }],
    });

    const resUnverified = await adminOrderPatch(
      makeAdminPatchRequest('ord_3', {
        action: 'COLLECT_COD_BALANCE',
        markDelivered: false,
        upiReference: 'UTR99998888',
        bankVerified: false,
      }),
      { params: Promise.resolve({ id: 'ord_3' }) }
    );
    expect(resUnverified.status).toBe(400);

    const resBadUtr = await adminOrderPatch(
      makeAdminPatchRequest('ord_3', {
        action: 'COLLECT_COD_BALANCE',
        markDelivered: false,
        upiReference: '12',
        bankVerified: true,
      }),
      { params: Promise.resolve({ id: 'ord_3' }) }
    );
    expect(resBadUtr.status).toBe(400);
  });

  it('rejects duplicate balance collection and reused UTR', async () => {
    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord_4',
      orderNumber: 'KHF-1004',
      paymentMethod: 'COD',
      paymentStatus: 'FULLY_PAID',
      orderStatus: 'SHIPPED',
      codRemainingAmount: 500,
      shipments: [{ trackingNumber: 'DEL444' }],
    });

    const resAlreadyPaid = await adminOrderPatch(
      makeAdminPatchRequest('ord_4', {
        action: 'COLLECT_COD_BALANCE',
        markDelivered: false,
        upiReference: 'UTR44445555',
        bankVerified: true,
      }),
      { params: Promise.resolve({ id: 'ord_4' }) }
    );
    expect(resAlreadyPaid.status).toBe(400);

    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord_5',
      orderNumber: 'KHF-1005',
      paymentMethod: 'COD',
      paymentStatus: 'COD_ADVANCE_PAID',
      orderStatus: 'SHIPPED',
      codRemainingAmount: 500,
      shipments: [{ trackingNumber: 'DEL555' }],
    });
    prismaMock.payment.findFirst.mockResolvedValueOnce({ id: 'existing_pay', orderId: 'ord_1' });

    const resDupUtr = await adminOrderPatch(
      makeAdminPatchRequest('ord_5', {
        action: 'COLLECT_COD_BALANCE',
        markDelivered: false,
        upiReference: 'UTR4321987654',
        bankVerified: true,
      }),
      { params: Promise.resolve({ id: 'ord_5' }) }
    );
    expect(resDupUtr.status).toBe(409);
  });

  it('rejects non-COD order and unconfirmed 50% advance', async () => {
    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord_6',
      orderNumber: 'KHF-1006',
      paymentMethod: 'CASHFREE',
      paymentStatus: 'PAID',
      orderStatus: 'SHIPPED',
      codRemainingAmount: 0,
      shipments: [{ trackingNumber: 'DEL666' }],
    });

    const resNonCod = await adminOrderPatch(
      makeAdminPatchRequest('ord_6', {
        action: 'COLLECT_COD_BALANCE',
        markDelivered: false,
        upiReference: 'UTR66667777',
        bankVerified: true,
      }),
      { params: Promise.resolve({ id: 'ord_6' }) }
    );
    expect(resNonCod.status).toBe(400);

    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord_7',
      orderNumber: 'KHF-1007',
      paymentMethod: 'COD',
      paymentStatus: 'COD_ADVANCE_PENDING',
      orderStatus: 'NEW',
      codRemainingAmount: 500,
      shipments: [],
    });

    const resUnpaidAdvance = await adminOrderPatch(
      makeAdminPatchRequest('ord_7', {
        action: 'COLLECT_COD_BALANCE',
        markDelivered: false,
        upiReference: 'UTR77778888',
        bankVerified: true,
      }),
      { params: Promise.resolve({ id: 'ord_7' }) }
    );
    expect(resUnpaidAdvance.status).toBe(400);
  });

  it('blocks direct FULLY_PAID and manual PAID/COD_ADVANCE_PAID overrides via admin PATCH API', async () => {
    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord_8',
      orderNumber: 'KHF-1008',
      paymentMethod: 'COD',
      paymentStatus: 'COD_ADVANCE_PAID',
      orderStatus: 'SHIPPED',
      codRemainingAmount: 500,
      shipments: [{ trackingNumber: 'DEL888' }],
    });

    const resDirectFullyPaid = await adminOrderPatch(
      makeAdminPatchRequest('ord_8', { paymentStatus: 'FULLY_PAID' }),
      { params: Promise.resolve({ id: 'ord_8' }) }
    );
    expect(resDirectFullyPaid.status).toBe(400);
    expect(prismaMock.order.update).not.toHaveBeenCalled();

    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord_9',
      orderNumber: 'KHF-1009',
      paymentMethod: 'CASHFREE',
      paymentStatus: 'PAYMENT_PENDING',
      orderStatus: 'NEW',
      codRemainingAmount: 0,
      shipments: [],
    });

    const resDirectPaid = await adminOrderPatch(
      makeAdminPatchRequest('ord_9', { paymentStatus: 'PAID' }),
      { params: Promise.resolve({ id: 'ord_9' }) }
    );
    expect(resDirectPaid.status).toBe(400);

    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord_10',
      orderNumber: 'KHF-1010',
      paymentMethod: 'CASHFREE',
      paymentStatus: 'PAYMENT_PENDING',
      orderStatus: 'NEW',
      codRemainingAmount: 0,
      shipments: [],
    });

    const resUnpaidFullyPaid = await adminOrderPatch(
      makeAdminPatchRequest('ord_10', { paymentStatus: 'FULLY_PAID' }),
      { params: Promise.resolve({ id: 'ord_10' }) }
    );
    expect(resUnpaidFullyPaid.status).toBe(400);
  });

  it('preserves full Cashfree PAID -> FULLY_PAID, refund transitions, and order cancellation with audit logs', async () => {
    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord_11',
      orderNumber: 'KHF-1011',
      paymentMethod: 'CASHFREE',
      paymentStatus: 'PAID',
      orderStatus: 'CONFIRMED',
      codRemainingAmount: 0,
      shipments: [],
    });
    prismaMock.order.update.mockResolvedValueOnce({
      id: 'ord_11',
      orderNumber: 'KHF-1011',
      paymentStatus: 'REFUND_PENDING',
      orderStatus: 'CANCELLED',
    });

    const resRefund = await adminOrderPatch(
      makeAdminPatchRequest('ord_11', {
        orderStatus: 'CANCELLED',
        paymentStatus: 'REFUND_PENDING',
      }),
      { params: Promise.resolve({ id: 'ord_11' }) }
    );
    expect(resRefund.status).toBe(200);
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'UPDATE_ECOMMERCE_PAYMENT_STATUS',
      }),
    });

    prismaMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord_12',
      orderNumber: 'KHF-1012',
      paymentMethod: 'CASHFREE',
      paymentStatus: 'REFUND_PENDING',
      orderStatus: 'CANCELLED',
      codRemainingAmount: 0,
      shipments: [],
    });
    prismaMock.order.update.mockResolvedValueOnce({
      id: 'ord_12',
      orderNumber: 'KHF-1012',
      paymentStatus: 'REFUNDED',
      orderStatus: 'CANCELLED',
    });

    const resRefunded = await adminOrderPatch(
      makeAdminPatchRequest('ord_12', { paymentStatus: 'REFUNDED' }),
      { params: Promise.resolve({ id: 'ord_12' }) }
    );
    expect(resRefunded.status).toBe(200);
  });
});
