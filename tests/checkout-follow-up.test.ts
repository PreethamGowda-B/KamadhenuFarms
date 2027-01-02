import { describe, expect, it } from 'vitest';
import { checkoutFollowUpUrl, FOLLOW_UP_MIN_AGE_MS, FOLLOW_UP_MAX_AGE_MS } from '@/lib/checkout-follow-up';
const now = Date.parse('2027-01-02T08:00:00Z');
const order = { orderNumber: 'KHF-ORD-2027-1', orderStatus: 'NEW', paymentStatus: 'PAYMENT_PENDING', createdAt: new Date(now - FOLLOW_UP_MIN_AGE_MS), customer: { mobile: '9876543210' } };
describe('manual incomplete checkout support', () => {
  it('opens an editable WhatsApp draft and warns against duplicate payment', () => {
    const url = new URL(checkoutFollowUpUrl(order, now)!);
    expect(url.origin + url.pathname).toBe('https://wa.me/919876543210');
    expect(url.searchParams.get('text')).toContain('If money was debited, please do not pay again');
    expect(url.searchParams.get('text')).not.toContain('https://');
    expect(checkoutFollowUpUrl({ ...order, customer: { mobile: '+91 98765 43210' } }, now)).toBe(url.href);
  });
  it('does not contact recent active sessions, old orders or paid/cancelled/refunded orders', () => {
    for (const bad of [{ ...order, createdAt: new Date(now - 1000) }, { ...order, createdAt: new Date(now - FOLLOW_UP_MAX_AGE_MS - 1) }, { ...order, paymentStatus: 'PAID' }, { ...order, paymentStatus: 'REFUNDED' }, { ...order, orderStatus: 'CANCELLED' }, { ...order, customer: { mobile: '1234' } }]) expect(checkoutFollowUpUrl(bad, now)).toBeNull();
  });
});
