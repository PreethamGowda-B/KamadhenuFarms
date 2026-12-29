import { describe, expect, it } from 'vitest';
import { publicEvent, productView, parseAnalyticsContext, purchaseEvent, isBusinessWhatsApp, encodeAnalyticsCheckoutContext, parseAnalyticsCheckoutContext } from '@/lib/ecommerce-analytics';

const hash = 'a'.repeat(64);
const order = {
  currency: 'INR', subtotal: 1347, discount: 100, shippingFee: 99, total: 1346,
  paymentStatus: 'PAID', orderStatus: 'CONFIRMED', paymentMethod: 'CASHFREE',
  cashfreePaymentId: 'never-transmitted',
  items: [{ productId: 'p1', weightVariant: '500g', quantity: 3, unitPrice: 449, totalPrice: 1347 }],
};

describe('consent-safe ecommerce payloads', () => {
  it('matches Merchant Center SKU IDs and authoritative INR prices, strips all other properties', () => {
    const event = publicEvent('add_to_cart', [{ id: 'p1', size: '500g', qty: 2, name: 'Private name', email: 'x@example.com', price: 1 }]);
    expect(event).toEqual({ currency: 'INR', value: 898, items: [{ item_id: 'p1-500g', item_name: 'Pure Raw Honey', item_variant: '500g', item_category: 'raw', price: 449, quantity: 2 }] });
  });
  it('does not let the public bridge emit purchase, arbitrary events, or invalid variants', () => {
    expect(publicEvent('purchase', [{ id: 'p1', size: '500g', qty: 1 }])).toBeNull();
    expect(publicEvent('bogus', [])).toBeNull();
    expect(publicEvent('add_to_cart', [{ id: 'p3', size: '1kg', qty: 1 }])).toBeNull();
    expect(publicEvent('add_to_cart', [{ id: 'p1', size: '1kg', qty: -1 }])).toBeNull();
  });
  it('measures all items in cart and excludes shipping from checkout value', () => {
    expect(publicEvent('begin_checkout', [{ id: 'p1', size: '250g', qty: 1 }, { id: 'p2', size: '1kg', qty: 2 }])).toMatchObject({ currency: 'INR', value: 2648 });
    expect(productView('/products/dry-fruits-honey/1kg')).toEqual([{ id: 'p2', size: '1kg', qty: 1 }]);
    expect(productView('/order-confirmation')).toBeNull();
  });
  it('never forwards WhatsApp link, message content or phone numbers', () => {
    expect(isBusinessWhatsApp('https://wa.me/919980114675?text=private')).toBe(true);
    expect(isBusinessWhatsApp('https://wa.me/919980114675-other')).toBe(false);
    expect(isBusinessWhatsApp('https://wa.me/?text=private')).toBe(false);
    expect(publicEvent('whatsapp_click', { message: 'private' })).toEqual({ contact_method: 'whatsapp' });
  });
  it('accepts only recent numeric analytics session and client identifiers', () => {
    const now = 1798190000000;
    const context = { clientId: '123456.1798189900', sessionId: 1798189900, capturedAt: now - 1000 };
    expect(parseAnalyticsContext({ ...context, email: 'private' }, now)).toEqual(context);
    expect(parseAnalyticsContext({ ...context, clientId: 'someone@example.com' }, now)).toBeNull();
    expect(parseAnalyticsContext({ ...context, capturedAt: now - 86400001 }, now)).toBeNull();
    expect(parseAnalyticsContext({ ...context, sessionId: 1 }, now)).toBeNull();
  });
  it('validates the short-lived checkout cookie without storing customer or order data', () => {
    const now = 1798190000000;
    const context = { clientId: '123456.1798189900', sessionId: 1798189900, capturedAt: now - 1000 };
    expect(parseAnalyticsCheckoutContext(encodeAnalyticsCheckoutContext(context), now)).toEqual(context);
    expect(parseAnalyticsCheckoutContext(encodeAnalyticsCheckoutContext(context), now+86400001)).toBeNull();
    expect(parseAnalyticsCheckoutContext('someone@example.com:123:456', now)).toBeNull();
    expect(parseAnalyticsCheckoutContext('123.456:1:1798190000000:private', now)).toBeNull();
  });
  it('counts verified full payment using net item value, shipping separately, exact paise rounding and no PII', () => {
    const result = purchaseEvent(order, hash);
    expect(result).toMatchObject({ transaction_id: hash, currency: 'INR', value: 1247, shipping: 99 });
    expect(result!.items.reduce((sum, i) => sum + Math.round(i.price * 100) * i.quantity, 0)).toBe(124700);
    expect(JSON.stringify(result)).not.toContain('never-transmitted');
  });
  it.each(['PAYMENT_PENDING','FAILED','COD_ADVANCE_PENDING','COD_ADVANCE_PAID','COD_BALANCE_PENDING','REFUNDED'])('does not count %s', status => {
    expect(purchaseEvent({ ...order, paymentStatus: status }, hash)).toBeNull();
  });
  it('rejects cancelled orders, inconsistent amounts, empty ID, unsupported product and missing verified payment', () => {
    expect(purchaseEvent({ ...order, orderStatus: 'CANCELLED' }, hash)).toBeNull();
    expect(purchaseEvent({ ...order, total: 1 }, hash)).toBeNull();
    expect(purchaseEvent({ ...order, cashfreePaymentId: null }, hash)).toBeNull();
    expect(purchaseEvent({ ...order, items: [{ ...order.items[0], productId: 'private' }] }, hash)).toBeNull();
    expect(purchaseEvent(order, '')).toBeNull();
  });
});
