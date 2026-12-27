import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { farmLocalBusinessSchema, merchantOrganizationSchema } from '../src/lib/merchant-structured-data';
const address = 'Magadi Main Road, Cross, Thavarekere, Lakshmipura (Bychaguppe), Karnataka 562130';
describe('farm address matches Google Business Profile', () => {
  it('publishes the confirmed address in the homepage, terms and order confirmation', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html.split(address).length - 1).toBe(2);
    expect(html).not.toContain('Cholanayakanahalli');
    expect(html).toContain('View our farm on Google Maps');
    expect(html).toContain(encodeURIComponent('Kamadhenu Farms, ' + address));
    for (const path of ['src/app/terms/page.tsx', 'src/app/order-confirmation/page.tsx']) {
      expect(readFileSync(path, 'utf8')).toContain(address);
    }
  });
  it('uses the same postal address in both rendered schemas without unverified coordinates', () => {
    const local = farmLocalBusinessSchema();
    expect(local.name).toBe('Kamadhenu Farms');
    expect(local.address).toEqual(merchantOrganizationSchema().address);
    expect([local.address.streetAddress, local.address.addressLocality, local.address.addressRegion + ' ' + local.address.postalCode].join(', ')).toBe(address);
    expect(local).not.toHaveProperty('geo');
    expect(local).not.toHaveProperty('aggregateRating');
    expect(readFileSync('src/app/page.tsx', 'utf8')).toContain('serializeMerchantSchema(farmLocalBusinessSchema())');
  });
});
