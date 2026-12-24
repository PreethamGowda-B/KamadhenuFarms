import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { issueShippingQuote, verifyShippingQuote, SHIPPING_QUOTE_TTL_MS } from '@/lib/shippingQuote';

const pin = '560038';
const items = [{ productId: 'p1', weightVariant: '500g', quantity: 1 }];
const quote = { serviceable: true, shippingFee: 99, courierName: 'Bangalore Express Courier', estimatedDays: '1-2 Days' };
const now = 1_800_000_000_000;

describe('Server-signed shipping quote', () => {
  beforeEach(() => {
    vi.stubEnv('ORDER_TOKEN_SECRET', 'test-shipping-secret-long-enough-for-hmac-123456789');
    vi.stubEnv('JWT_SECRET', '');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('accepts only a fresh signed quote for the same authoritative cart and PIN', () => {
    const token = issueShippingQuote(pin, items, 449, quote, now);
    expect(token).toBeTruthy();
    expect(verifyShippingQuote(token, pin, items, 449, now + 1000)).toEqual(quote);
    expect(verifyShippingQuote(token, '400001', items, 449, now + 1000)).toBeNull();
    expect(verifyShippingQuote(token, pin, [{ ...items[0], quantity: 2 }], 898, now + 1000)).toBeNull();
    expect(verifyShippingQuote(token, pin, items, 1, now + 1000)).toBeNull();
    expect(verifyShippingQuote(token, pin, items, 449, now + SHIPPING_QUOTE_TTL_MS)).toBeNull();
  });

  it('rejects tampering with the signed fee or other claims', () => {
    const token = issueShippingQuote(pin, items, 449, quote, now)!;
    const [body, signature] = token.split('.');
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    decoded.result.shippingFee = 0;
    const tampered = Buffer.from(JSON.stringify(decoded)).toString('base64url') + '.' + signature;
    expect(verifyShippingQuote(tampered, pin, items, 449, now + 1)).toBeNull();
    expect(verifyShippingQuote('not-a-token', pin, items, 449, now)).toBeNull();
    expect(verifyShippingQuote('x'.repeat(4097), pin, items, 449, now)).toBeNull();
  });

  it('does not sign fake subtotals, malformed quantities or variants the shipping engine did not price', () => {
    expect(issueShippingQuote(pin, items, 999, quote, now)).toBeUndefined();
    expect(issueShippingQuote(pin, [{ ...items[0], weightVariant: ' 500g ' }], 449, quote, now)).toBeUndefined();
    expect(issueShippingQuote(pin, [{ ...items[0], quantity: '1' }], 449, quote, now)).toBeUndefined();
    expect(issueShippingQuote('000000', items, 449, quote, now)).toBeUndefined();
    vi.stubEnv('ORDER_TOKEN_SECRET', '');
    expect(issueShippingQuote(pin, items, 449, quote, now)).toBeUndefined();
  });
});
