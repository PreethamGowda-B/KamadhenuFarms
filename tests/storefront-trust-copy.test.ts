import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calculateShippingCharge } from '@/lib/shipping';
import { PRODUCTS } from '@/lib/products';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('Storefront trust and shipping copy', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('distinguishes online from WhatsApp ordering and avoids conflicting purity claims', () => {
    const html = read('index.html');
    const script = read('public/script.js');
    expect(html).toContain('paying securely via Cashfree');
    expect(html).toContain('Prefer to order by chat? Select Order on WhatsApp.');
    expect(html).not.toContain('Complete Order via WhatsApp');
    expect(html).not.toMatch(/unfiltered|cold-filtered|avoiding quick insulin spikes/i);
    expect(script).not.toMatch(/unfiltered|cold-filtered|'Zero Sugar'/i);
    expect(html).toContain('children under 12 months');
    expect(PRODUCTS.p2.baseDesc).toContain('Contains tree nuts.');
    expect(script).toContain('Contains tree nuts.');
    expect(html).not.toContain('Verified Customer,');
    expect(html).not.toContain('10,000+');
    expect(html).not.toContain('data-target="20"');
    expect(script).not.toContain('reviewsCount || 150');
  });

  it('documents the existing shipping threshold, including exactly Rs 999', async () => {
    vi.stubEnv('SHIPROCKET_EMAIL', '');
    vi.stubEnv('SHIPROCKET_PASSWORD', '');
    vi.stubEnv('SHIPROCKET_TOKEN', '');
    const items = [{ productId: 'p1', weightVariant: '500g', quantity: 1 }];
    expect((await calculateShippingCharge('560038', items, 998)).shippingFee).toBeGreaterThan(0);
    expect((await calculateShippingCharge('560038', items, 999)).shippingFee).toBe(0);
    expect((await calculateShippingCharge('400001', items, 998)).shippingFee).toBeGreaterThan(99);
    expect((await calculateShippingCharge('400001', items, 999)).shippingFee).toBe(99);
    const policy = read('src/app/shipping-policy/page.tsx');
    expect(policy).toContain('₹999 or more (before discounts)');
    expect(policy).toContain('₹99 outside Karnataka');
  });
});
