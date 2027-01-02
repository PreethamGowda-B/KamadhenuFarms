export const FOLLOW_UP_MIN_AGE_MS = 30 * 60 * 1000;
export const FOLLOW_UP_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const FOLLOW_UP_PAYMENT_STATUSES = ['PAYMENT_PENDING', 'COD_ADVANCE_PENDING', 'FAILED'] as const;

type FollowUpOrder = {
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  createdAt: string | Date;
  customer?: { name?: string | null; mobile?: string | null } | null;
};

export function checkoutFollowUpUrl(order: FollowUpOrder, now = Date.now()): string | null {
  const age = now - new Date(order.createdAt).getTime();
  if (!Number.isFinite(age) || age < FOLLOW_UP_MIN_AGE_MS || age > FOLLOW_UP_MAX_AGE_MS || order.orderStatus !== 'NEW'
    || !FOLLOW_UP_PAYMENT_STATUSES.some(status => status === order.paymentStatus)) return null;
  const phone = (order.customer?.mobile || '').replace(/\D/g, '');
  const mobile = /^91[6-9]\d{9}$/.test(phone) ? phone : /^[6-9]\d{9}$/.test(phone) ? `91${phone}` : '';
  if (!mobile || !/^KHF-ORD-[A-Z0-9-]{1,50}$/.test(order.orderNumber)) return null;
  const message = `Hello! This is Kamadhenu Honey Farms. We noticed that your checkout (${order.orderNumber}) may not have completed. Did you have any trouble ordering or paying? We can help if you would like to continue. If money was debited, please do not pay again; let us check the payment status first. No worries if you no longer wish to order.`;
  return `https://wa.me/${mobile}?text=${encodeURIComponent(message)}`;
}
