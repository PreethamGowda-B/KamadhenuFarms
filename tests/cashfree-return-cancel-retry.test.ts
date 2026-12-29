import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  prismaMock,
  getCashfreeOrderPaymentsMock,
  getCashfreeOrderMock,
  terminateCashfreeOrderMock,
  notifyAdminNewOrderMock,
  notifyCustomerOrderConfirmedMock,
  notifyCustomerPaymentFailedMock,
} = vi.hoisted(() => ({
  prismaMock: {
    productInventory: { findMany: vi.fn() },
    order: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    payment: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    referralOffer: {
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    referralUsage: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    referralReward: {
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    adminNotification: {
      upsert: vi.fn(),
    },
    customer: {
      update: vi.fn(),
    },
    customerSession: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
  getCashfreeOrderPaymentsMock: vi.fn(),
  getCashfreeOrderMock: vi.fn(),
  terminateCashfreeOrderMock: vi.fn(),
  notifyAdminNewOrderMock: vi.fn(async () => {}),
  notifyCustomerOrderConfirmedMock: vi.fn(async () => {}),
  notifyCustomerPaymentFailedMock: vi.fn(async () => {}),
}));

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('@/lib/notifications', () => ({
  notifyAdminNewOrder: notifyAdminNewOrderMock,
  notifyCustomerOrderConfirmed: notifyCustomerOrderConfirmedMock,
  notifyCustomerPaymentFailed: notifyCustomerPaymentFailedMock,
}));
vi.mock('@/lib/ownerNotification', () => ({
  notifyOwnerNewOrder: vi.fn(async () => {}),
}));
vi.mock('@/lib/cashfree', async () => {
  const actual = await vi.importActual<typeof import('@/lib/cashfree')>('@/lib/cashfree');
  return {
    ...actual,
    getCashfreeConfig: () => ({
      clientId: 'cf_test_app',
      clientSecret: 'cf_test_secret',
      env: 'sandbox',
      baseUrl: 'https://sandbox.cashfree.com/pg',
      apiVersion: '2023-08-01',
    }),
    getCashfreeOrderPayments: getCashfreeOrderPaymentsMock,
    getCashfreeOrder: getCashfreeOrderMock,
    terminateCashfreeOrder: terminateCashfreeOrderMock,
  };
});

process.env.JWT_SECRET = 'test-jwt-secret-key-for-kamadhenu-unit-tests-2026';

import { GET as cashfreeReturnGet } from '@/app/api/checkout/return/route';
import { POST as checkoutVerifyPost } from '@/app/api/checkout/verify/route';
import { POST as retryOrderPost } from '@/app/api/checkout/retry-order/route';
import { signOrderAccessToken } from '@/lib/customerAuth';

function makePendingOrder(overrides: Record<string, any> = {}) {
  return {
    id: 'ord_cf_1',
    orderNumber: 'KHF-ORD-CF1',
    customerId: 'cust_cf_1',
    total: 1000,
    subtotal: 1000,
    shippingFee: 0,
    discount: 0,
    advanceAmount: 0,
    advancePaidAmount: 0,
    codRemainingAmount: 0,
    currency: 'INR',
    paymentMethod: 'CASHFREE',
    paymentStatus: 'PAYMENT_PENDING',
    orderStatus: 'NEW',
    cashfreeOrderId: 'KHF-ORD-CF1',
    referralCode: null,
    customer: {
      id: 'cust_cf_1',
      name: 'Meera',
      mobile: '9876543210',
      email: 'meera@example.com',
    },
    items: [
      {
        id: 'oi_1',
        productId: 'p1',
        productNameSnapshot: 'Pure Raw Forest Honey',
        weightVariant: '1kg',
        quantity: 1,
        unitPrice: 1000,
        totalPrice: 1000,
      },
    ],
    shippingAddress: {
      recipientName: 'Meera', mobileNumber: '9876543210',
      addressLine1: '12 MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560038',
    },
    payments: [],
    shipments: [],
    ...overrides,
  };
}

describe('Cashfree Return, Cancellation, Failure, Pending & Retry Flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.productInventory.findMany.mockResolvedValue([]);
    terminateCashfreeOrderMock.mockReset().mockRejectedValue(new Error("Unexpected termination"));
    prismaMock.$transaction.mockImplementation(async (cb: any) => cb(prismaMock));
  });

  it('treats an expired Cashfree order with no attempts as CANCELLED and redirects to checkout', async () => {
    const order = makePendingOrder();
    prismaMock.order.findFirst.mockResolvedValue(order);
    getCashfreeOrderPaymentsMock.mockResolvedValue([]);
    getCashfreeOrderMock.mockResolvedValue({
      order_id: 'KHF-ORD-CF1',
      order_status: 'EXPIRED',
      payment_session_id: 'sess_123',
    });

    const token = signOrderAccessToken('KHF-ORD-CF1', 'cust_cf_1');

    // 1. /api/checkout/verify returns CANCELLED (never PAID or PENDING)
    const verifyReq = new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orderNumber: 'KHF-ORD-CF1', token }),
    });
    const verifyRes = await checkoutVerifyPost(verifyReq);
    expect(verifyRes.status).toBe(200);
    const verifyJson = await verifyRes.json();
    expect(verifyJson.success).toBe(false);
    expect(verifyJson.cancelled).toBe(true);
    expect(verifyJson.status).toBe('CANCELLED');
    expect(verifyJson.message).toContain('If money was debited, do not pay again');

    // 2. /api/checkout/return ignores forged ?status=confirmed and redirects to /?checkoutStatus=cancelled
    const returnReq = new NextRequest(
      `https://www.kamadhenuhoneyfarms.in/api/checkout/return?orderNumber=KHF-ORD-CF1&status=confirmed&token=${encodeURIComponent(token)}`
    );
    const returnRes = await cashfreeReturnGet(returnReq);
    expect(returnRes.status).toBe(302);
    const location = new URL(returnRes.headers.get('location') || '');
    expect(location.pathname).toBe('/');
    expect(location.searchParams.get('checkoutStatus')).toBe('cancelled');
    expect(location.searchParams.get('orderNumber')).toBe('KHF-ORD-CF1');
  });

  it('marks FAILED attempts as FAILED and redirects return_url to /?checkoutStatus=failed', async () => {
    const order = makePendingOrder();
    prismaMock.order.findFirst.mockResolvedValue(order);
    prismaMock.order.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.adminNotification.upsert.mockResolvedValue({ id: 'notif_fail_1' });
    getCashfreeOrderMock.mockResolvedValue({ order_status: 'ACTIVE' });
    getCashfreeOrderPaymentsMock.mockResolvedValue([
      {
        cf_payment_id: 'cf_fail_1',
        payment_status: 'FAILED',
        payment_message: 'Bank declined transaction',
        payment_time: new Date().toISOString(),
      },
    ]);

    const token = signOrderAccessToken('KHF-ORD-CF1', 'cust_cf_1');
    const returnReq = new NextRequest(
      `https://www.kamadhenuhoneyfarms.in/api/checkout/return?orderNumber=KHF-ORD-CF1&token=${encodeURIComponent(token)}`
    );
    const returnRes = await cashfreeReturnGet(returnReq);
    expect(returnRes.status).toBe(302);
    const location = new URL(returnRes.headers.get('location') || '');
    expect(location.pathname).toBe('/');
    expect(location.searchParams.get('checkoutStatus')).toBe('failed');
    expect(prismaMock.order.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { paymentStatus: 'FAILED' },
      })
    );
  });

  it('keeps PENDING payments pending and routes return_url to /order-confirmation?status=pending', async () => {
    const order = makePendingOrder();
    prismaMock.order.findFirst.mockResolvedValue(order);
    getCashfreeOrderPaymentsMock.mockResolvedValue([
      {
        cf_payment_id: 'cf_pend_1',
        payment_status: 'PENDING',
        payment_time: new Date().toISOString(),
      },
    ]);

    const token = signOrderAccessToken('KHF-ORD-CF1', 'cust_cf_1');

    const verifyReq = new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orderNumber: 'KHF-ORD-CF1', token }),
    });
    const verifyRes = await checkoutVerifyPost(verifyReq);
    expect(verifyRes.status).toBe(202);
    const verifyJson = await verifyRes.json();
    expect(verifyJson.pending).toBe(true);
    expect(verifyJson.status).toBe('PENDING');

    const returnReq = new NextRequest(
      `https://www.kamadhenuhoneyfarms.in/api/checkout/return?orderNumber=KHF-ORD-CF1&token=${encodeURIComponent(token)}`
    );
    const returnRes = await cashfreeReturnGet(returnReq);
    expect(returnRes.status).toBe(302);
    const location = new URL(returnRes.headers.get('location') || '');
    expect(location.pathname).toBe('/order-confirmation');
    expect(location.searchParams.get('status')).toBe('pending');
  });

  it('keeps an empty ACTIVE order pending instead of showing cancellation', async () => {
    const order = makePendingOrder();
    prismaMock.order.findFirst.mockResolvedValue(order);
    getCashfreeOrderPaymentsMock.mockResolvedValue([]);
    getCashfreeOrderMock.mockResolvedValue({ order_status: 'ACTIVE' });
    const token = signOrderAccessToken(order.orderNumber, order.customerId);
    const body = JSON.stringify({ orderNumber: order.orderNumber, token });
    const req = new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    const res = await checkoutVerifyPost(req);
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ pending: true, status: 'PENDING' });
    expect(prismaMock.order.updateMany).not.toHaveBeenCalled();
  });

  it('distinguishes an unstarted ACTIVE order and only reopens its original session on explicit request', async () => {
    const order = makePendingOrder({ total: 1698 });
    prismaMock.order.findFirst.mockResolvedValue(order);
    getCashfreeOrderPaymentsMock.mockResolvedValue([]);
    getCashfreeOrderMock.mockResolvedValue({
      order_id: order.orderNumber,
      order_status: 'ACTIVE',
      order_amount: 1698,
      order_currency: 'INR',
      payment_session_id: 'original_only',
      order_expiry_time: new Date(Date.now() + 600_000).toISOString(),
    });
    const token = signOrderAccessToken(order.orderNumber, order.customerId);
    const check = (body: Record<string, unknown>) => checkoutVerifyPost(new NextRequest(
      'https://www.kamadhenuhoneyfarms.in/api/checkout/verify', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orderNumber: order.orderNumber, token, ...body }),
      }));
    const before = await check({});
    expect(before.status).toBe(202);
    const beforeJson = await before.json();
    expect(beforeJson).toMatchObject({ status: 'NOT_STARTED', pending: true, canResume: true, amount: 1698, currency: 'INR' });
    expect(beforeJson.paymentSessionId).toBeUndefined();
    const unauthorized = await check({ token: 'invalid', resumeExisting: true });
    expect(unauthorized.status).toBe(403);
    const explicit = await check({ resumeExisting: true });
    expect(explicit.status).toBe(200);
    expect(await explicit.json()).toMatchObject({ status: 'NOT_STARTED', canResume: true, paymentSessionId: 'original_only', environment: 'sandbox' });
    // Payment submitted after the first check must block resumption.
    getCashfreeOrderPaymentsMock.mockResolvedValue([{ payment_status: 'PENDING' }]);
    const pending = await check({ resumeExisting: true });
    expect(pending.status).toBe(202);
    expect(await pending.json()).not.toHaveProperty('paymentSessionId');
    expect(prismaMock.order.updateMany).not.toHaveBeenCalled();
  });

  it('does not resume an ACTIVE session when gateway amount or identity is inconsistent', async () => {
    const order = makePendingOrder();
    prismaMock.order.findFirst.mockResolvedValue(order);
    getCashfreeOrderPaymentsMock.mockResolvedValue([]);
    const token = signOrderAccessToken(order.orderNumber, order.customerId);
    for (const overrides of [
      { order_amount: 999 }, { order_id: 'wrong-order' }, { order_currency: 'USD' },
      { order_expiry_time: new Date(Date.now() - 60000).toISOString() },
    ]) {
      getCashfreeOrderMock.mockResolvedValue({ order_id: order.orderNumber, order_status: 'ACTIVE',
        order_amount: 1000, order_currency: 'INR', payment_session_id: 'original', ...overrides });
      const response = await checkoutVerifyPost(new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/verify', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orderNumber: order.orderNumber, token, resumeExisting: true }),
      }));
      expect(response.status).toBe(202);
      const data = await response.json();
      expect(data.status).toBe('PENDING');
      expect(data.paymentSessionId).toBeUndefined();
    }
  });

  it('reuses a matching cart and waits for closure of an ACTIVE order after cart/address changes', async () => {
    const order = makePendingOrder({
      total: 1698, items: [{ productId: 'p1', weightVariant: '1kg', quantity: 2, unitPrice: 849, totalPrice: 1698 }],
      shippingAddress: { recipientName: 'Meera', mobileNumber: '9876543210', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560038' },
    });
    prismaMock.order.findFirst.mockResolvedValue(order);
    getCashfreeOrderPaymentsMock.mockResolvedValue([]);
    getCashfreeOrderMock.mockResolvedValue({ order_id: order.orderNumber, order_status: 'ACTIVE',
      order_amount: 1698, order_currency: 'INR', payment_session_id: 'original' });
    const token = signOrderAccessToken(order.orderNumber, order.customerId);
    const retry = (quantity: number, addressLine1 = '12 MG Road') => retryOrderPost(new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/retry-order', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orderNumber: order.orderNumber, token, pincode: '560038', mobile: '9876543210',
        name: 'Meera', addressLine1, city: 'Bengaluru', state: 'Karnataka',
        paymentMethod: 'cashfree', items: [{ productId: 'p1', weightVariant: '1kg', quantity }] }),
    }));
    const match = await retry(2);
    expect(match.status).toBe(200);
    expect(await match.json()).toMatchObject({ reused: true, paymentSessionId: 'original' });
    expect(terminateCashfreeOrderMock).not.toHaveBeenCalled();
    terminateCashfreeOrderMock.mockResolvedValue({ order_id: order.orderNumber, order_status: 'TERMINATION_REQUESTED', order_amount: 1698, order_currency: 'INR' });
    const changed = await retry(1);
    expect(changed.status).toBe(202);
    const changedJson = await changed.json();
    expect(changedJson.pending).toBe(true);
    expect(changedJson.closingPreviousSession).toBe(true);
    expect(terminateCashfreeOrderMock).toHaveBeenCalledWith(order.orderNumber);
    expect(changedJson.safeToCreateNewOrder).toBeUndefined();
    expect(changedJson.paymentSessionId).toBeUndefined();
    const moved = await retry(2, 'Different address');
    expect(moved.status).toBe(202);
    expect(await moved.json()).not.toHaveProperty('paymentSessionId');
    expect(prismaMock.order.updateMany).not.toHaveBeenCalled();
  });

  describe('Changed-cart payment recovery', () => {
    const order = makePendingOrder({ total: 1698, items: [{ productId: 'p1', weightVariant: '1kg', quantity: 2, unitPrice: 849, totalPrice: 1698 }] });
    const gateway = { order_id: order.orderNumber, order_amount: 1698, order_currency: 'INR', payment_session_id: 'old-session' };
    const active = { ...gateway, order_status: 'ACTIVE' };
    const closed = { ...gateway, order_status: 'TERMINATED' };
    const retry = (overrides = {}) => retryOrderPost(new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/retry-order', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orderNumber: order.orderNumber, token: signOrderAccessToken(order.orderNumber, order.customerId), pincode: '560038', mobile: '9876543210', name: 'Meera', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', paymentMethod: 'cashfree', items: [{ productId: 'p2', weightVariant: '500g', quantity: 1 }], ...overrides }),
    }));

    beforeEach(() => {
      getCashfreeOrderMock.mockReset().mockResolvedValue(active);
      getCashfreeOrderPaymentsMock.mockReset().mockResolvedValue([]);
      prismaMock.order.findFirst.mockResolvedValue(order);
      prismaMock.order.updateMany.mockResolvedValue({ count: 1 });
      terminateCashfreeOrderMock.mockResolvedValue(closed);
    });

    it('authorizes a fresh session only after termination, fresh order and attempt checks, and a successful database claim', async () => {
      getCashfreeOrderMock.mockResolvedValueOnce(active).mockResolvedValueOnce(closed);
      const response = await retry();
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ requiresNewOrder: true, safeToCreateNewOrder: true });
      expect(terminateCashfreeOrderMock).toHaveBeenCalledWith(order.orderNumber);
      expect(getCashfreeOrderPaymentsMock).toHaveBeenCalledTimes(2);
      expect(prismaMock.order.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ id: order.id, orderStatus: 'NEW' }),
        data: { orderStatus: 'CANCELLED', paymentStatus: 'FAILED' },
      }));
    });

    it('allows a new basket after the provider confirms an earlier termination', async () => {
      getCashfreeOrderMock.mockResolvedValueOnce({ ...gateway, order_status: 'TERMINATION_REQUESTED' }).mockResolvedValueOnce(closed);
      const first = await retry();
      expect(first.status).toBe(202);
      expect(await first.json()).toMatchObject({ closingPreviousSession: true });
      expect(prismaMock.order.updateMany).not.toHaveBeenCalled();
      const next = await retry();
      expect(next.status).toBe(200);
      expect(await next.json()).toMatchObject({ safeToCreateNewOrder: true });
      expect(terminateCashfreeOrderMock).not.toHaveBeenCalled();
    });

    it('never closes an order with a pending bank attempt', async () => {
      getCashfreeOrderPaymentsMock.mockResolvedValue([{ payment_status: 'PENDING' }]);
      const response = await retry();
      expect(response.status).toBe(202);
      expect(await response.json()).not.toHaveProperty('safeToCreateNewOrder');
      expect(terminateCashfreeOrderMock).not.toHaveBeenCalled();
      expect(prismaMock.order.updateMany).not.toHaveBeenCalled();
    });

    it.each(['PENDING', 'SUCCESS', 'UNKNOWN'])('blocks replacement if a %s attempt appears during termination', async (status) => {
      getCashfreeOrderMock.mockResolvedValueOnce(active).mockResolvedValueOnce(closed);
      getCashfreeOrderPaymentsMock.mockResolvedValueOnce([]).mockResolvedValueOnce([{ payment_status: status }]);
      const response = await retry();
      expect(response.status).toBe(202);
      expect(await response.json()).not.toHaveProperty('safeToCreateNewOrder');
      expect(prismaMock.order.updateMany).not.toHaveBeenCalled();
    });

    it.each([{ order_status: 'PAID' }, { order_id: 'other-order' }, { order_currency: 'USD' }, { order_amount: 1 }])('blocks unsafe termination response %j', async (overrides) => {
      terminateCashfreeOrderMock.mockResolvedValue({ ...closed, ...overrides });
      const response = await retry();
      expect(response.status).toBe(202);
      expect(await response.json()).not.toHaveProperty('safeToCreateNewOrder');
      expect(prismaMock.order.updateMany).not.toHaveBeenCalled();
    });

    it('blocks replacement if termination fails or the database claim is lost', async () => {
      terminateCashfreeOrderMock.mockRejectedValueOnce(new Error('Timeout'));
      const first = await retry();
      expect(first.status).toBe(202);
      expect(await first.json()).not.toHaveProperty('safeToCreateNewOrder');
      getCashfreeOrderMock.mockResolvedValueOnce(active).mockResolvedValueOnce(closed);
      prismaMock.order.updateMany.mockResolvedValueOnce({ count: 0 });
      const second = await retry();
      expect(second.status).toBe(202);
      expect(await second.json()).not.toHaveProperty('safeToCreateNewOrder');
    });

    it('forces price review before terminating an unpaid order when an admin changes the price', async () => {
      prismaMock.productInventory.findMany.mockResolvedValue([{ id: 'p2', retailPrices: { '250g': 449, '500g': 799, '1kg': 1199 } }]);
      const response = await retry({ items: [{ productId: 'p2', weightVariant: '500g', quantity: 1, expectedUnitPrice: 699 }] });
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ priceChanged: true });
      expect(terminateCashfreeOrderMock).not.toHaveBeenCalled();
      expect(prismaMock.order.updateMany).not.toHaveBeenCalled();
    });

    it('does not terminate on invalid replacement input', async () => {
      const response = await retry({ items: [] });
      expect(response.status).toBe(202);
      expect(terminateCashfreeOrderMock).not.toHaveBeenCalled();
    });

    it('returns an unstarted mobile payment to editable checkout instead of verification', async () => {
      const token = signOrderAccessToken(order.orderNumber, order.customerId);
      const res = await cashfreeReturnGet(new NextRequest(`https://www.kamadhenuhoneyfarms.in/api/checkout/return?orderNumber=${order.orderNumber}&token=${encodeURIComponent(token)}`));
      const location = new URL(res.headers.get('location')!);
      expect(location.pathname).toBe('/');
      expect(location.searchParams.get('checkoutStatus')).toBe('not_started');
      expect(location.searchParams.get('orderNumber')).toBe(order.orderNumber);
      expect(terminateCashfreeOrderMock).not.toHaveBeenCalled();
    });
  });

  it('returns pending on a gateway timeout and refuses a replacement order on retry', async () => {
    const order = makePendingOrder();
    prismaMock.order.findFirst.mockResolvedValue(order);
    getCashfreeOrderPaymentsMock.mockRejectedValue(new Error('gateway timed out'));
    const token = signOrderAccessToken(order.orderNumber, order.customerId);
    const body = JSON.stringify({ orderNumber: order.orderNumber, token });
    for (const handler of [checkoutVerifyPost, retryOrderPost]) {
      const req = new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
      const res = await handler(req);
      expect(res.status).toBe(202);
      const data = await res.json();
      expect(data.pending).toBe(true);
      expect(data.requiresNewOrder).toBeUndefined();
      expect(data.cancelled).toBeUndefined();
    }
    const returnRes = await cashfreeReturnGet(new NextRequest(`https://www.kamadhenuhoneyfarms.in/api/checkout/return?orderNumber=${order.orderNumber}&token=${encodeURIComponent(token)}`));
    expect(new URL(returnRes.headers.get('location')!).searchParams.get('status')).toBe('pending');
    expect(prismaMock.order.updateMany).not.toHaveBeenCalled();
  });

  it('keeps a successful Cashfree payment pending when the database transaction is unavailable', async () => {
    const order = makePendingOrder({ paymentMethod: 'COD', paymentStatus: 'COD_ADVANCE_PENDING', total: 17, advanceAmount: 9, codRemainingAmount: 8 });
    prismaMock.order.findFirst.mockResolvedValue(order);
    getCashfreeOrderPaymentsMock.mockResolvedValue([{ cf_payment_id: 'paid-advance', payment_status: 'SUCCESS', payment_amount: 9, payment_currency: 'INR' }]);
    prismaMock.$transaction.mockRejectedValueOnce(new Error('DB unavailable'));
    const token = signOrderAccessToken(order.orderNumber, order.customerId);
    const res = await checkoutVerifyPost(new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ orderNumber: order.orderNumber, token }) }));
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ pending: true, status: 'PENDING' });
    expect(prismaMock.order.updateMany).not.toHaveBeenCalled();
  });

  it('redirects database lookup errors to pending rather than encouraging repayment', async () => {
    prismaMock.order.findFirst.mockRejectedValueOnce(new Error('database unavailable'));
    const res = await cashfreeReturnGet(new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/return?orderNumber=KHF-ORD-CF1'));
    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/order-confirmation');
    expect(location.searchParams.get('status')).toBe('pending');
    expect(location.searchParams.get('orderNumber')).toBe('KHF-ORD-CF1');
  });

  it('settles SUCCESS payment on return_url and redirects to /order-confirmation', async () => {
    const order = makePendingOrder();
    prismaMock.order.findFirst.mockResolvedValue(order);
    prismaMock.order.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.payment.findFirst.mockResolvedValue(null);
    prismaMock.payment.create.mockResolvedValue({ id: 'pay_ok_1' });
    prismaMock.adminNotification.upsert.mockResolvedValue({ id: 'notif_ok_1' });
    prismaMock.customer.update.mockResolvedValue({ id: 'cust_cf_1' });
    prismaMock.order.findUnique.mockResolvedValue({
      ...order,
      paymentStatus: 'PAID',
      orderStatus: 'CONFIRMED',
    });
    prismaMock.order.count.mockResolvedValue(1);
    getCashfreeOrderPaymentsMock.mockResolvedValue([
      {
        cf_payment_id: 'cf_ok_1',
        payment_status: 'SUCCESS',
        payment_amount: 1000,
        payment_currency: 'INR',
        payment_method: { upi: {} },
        payment_completion_time: new Date().toISOString(),
      },
    ]);

    const token = signOrderAccessToken('KHF-ORD-CF1', 'cust_cf_1');
    const returnReq = new NextRequest(
      `https://www.kamadhenuhoneyfarms.in/api/checkout/return?orderNumber=KHF-ORD-CF1&token=${encodeURIComponent(token)}`
    );
    const returnRes = await cashfreeReturnGet(returnReq);
    expect(returnRes.status).toBe(302);
    const location = new URL(returnRes.headers.get('location') || '');
    expect(location.pathname).toBe('/order-confirmation');
    expect(location.searchParams.get('orderNumber')).toBe('KHF-ORD-CF1');
    expect(location.searchParams.get('status')).toBeNull();
  });

  it('reuses existing unpaid order & Cashfree session on retry without creating duplicate orders', async () => {
    const order = makePendingOrder({
      paymentStatus: 'FAILED',
      total: 1698,
      items: [
        {
          id: 'oi_1',
          productId: 'p1',
          productNameSnapshot: 'Pure Raw Honey',
          weightVariant: '1kg',
          quantity: 2,
          unitPrice: 849,
          totalPrice: 1698,
        },
      ],
    });
    prismaMock.order.findFirst.mockResolvedValue(order);
    prismaMock.order.updateMany.mockResolvedValue({ count: 1 });
    getCashfreeOrderPaymentsMock.mockResolvedValue([
      {
        cf_payment_id: 'cf_drop_1',
        payment_status: 'USER_DROPPED',
        payment_time: new Date().toISOString(),
      },
    ]);
    getCashfreeOrderMock.mockResolvedValue({
      order_id: 'KHF-ORD-CF1',
      order_status: 'ACTIVE',
      payment_session_id: 'session_reused_123',
      order_amount: 1698, order_currency: 'INR',
    });

    const token = signOrderAccessToken('KHF-ORD-CF1', 'cust_cf_1');
    const retryReq = new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/retry-order', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        orderNumber: 'KHF-ORD-CF1',
        token,
        pincode: '560038',
        mobile: '9876543210',
        name: 'Meera', addressLine1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka',
        paymentMethod: 'cashfree',
        items: [{ productId: 'p1', weightVariant: '1kg', quantity: 2 }],
      }),
    });

    const retryRes = await retryOrderPost(retryReq);
    expect(retryRes.status).toBe(200);
    const retryJson = await retryRes.json();
    expect(retryJson.success).toBe(true);
    expect(retryJson.reused).toBe(true);
    expect(retryJson.orderNumber).toBe('KHF-ORD-CF1');
    expect(retryJson.paymentSessionId).toBe('session_reused_123');
  });
});
