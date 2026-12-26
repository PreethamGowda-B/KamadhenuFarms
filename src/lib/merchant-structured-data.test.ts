import { describe, expect, it } from 'vitest';
import { merchantOffers, MERCHANT_ORIGIN } from './merchant-catalog';
import { merchantOrganizationSchema, merchantProductSchema, serializeMerchantSchema } from './merchant-structured-data';

describe('merchant structured data', () => {
  it('links to the real return policy without inventing an ordinary return period', () => {
    const organization = merchantOrganizationSchema();
    expect(organization.hasMerchantReturnPolicy).toEqual({
      '@type': 'MerchantReturnPolicy', merchantReturnLink: MERCHANT_ORIGIN + '/refund-policy',
    });
    expect(organization.hasShippingService.shippingConditions).toMatchObject({
      orderValue: { minValue: 999, currency: 'INR' },
      shippingRate: { maxValue: 99, currency: 'INR' },
      shippingDestination: { addressCountry: 'IN' },
    });
  });
  it('adds the shipping cap to qualifying items only', () => {
    for (const offer of merchantOffers([])) {
      const schema = merchantProductSchema(offer, true);
      expect(schema.offers.price).toBe(offer.price.toFixed(2));
      expect(schema.offers.seller['@id']).toBe(merchantOrganizationSchema()['@id']);
      if (offer.price >= 999) {
        expect(schema.offers.shippingDetails).toMatchObject({
          shippingRate: { maxValue: 99, currency: 'INR' }, shippingDestination: { addressCountry: 'IN' },
        });
      } else {
        expect(schema.offers).not.toHaveProperty('shippingDetails');
      }
      expect(schema).not.toHaveProperty('review');
      expect(schema).not.toHaveProperty('aggregateRating');
      expect(merchantProductSchema(offer, false).offers.availability).toBe('https://schema.org/OutOfStock');
    }
  });
  it('escapes the script element terminator in merchant-provided content', () => {
    const encoded = serializeMerchantSchema({ name: '</script>' });
    expect(encoded).not.toContain('<');
    expect(JSON.parse(encoded).name).toBe('</script>');
  });
});
