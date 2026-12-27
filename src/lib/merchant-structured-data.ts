import { MERCHANT_BRAND, MERCHANT_ORIGIN, type MerchantOffer } from './merchant-catalog';
import type { ProductReviewData } from './product-reviews';
import { FREE_SHIPPING_THRESHOLD, OUTSIDE_STATE_SUBSIDIZED_FEE } from './shipping';

const CONTEXT = 'https://schema.org';
const MERCHANT_ID = MERCHANT_ORIGIN + '/#organization';
const FARM_ID = MERCHANT_ORIGIN + '/#store';
// Public farm address as confirmed by the owner in Google Business Profile.
const FARM_ADDRESS = {
  '@type': 'PostalAddress', streetAddress: 'Magadi Main Road, Cross, Thavarekere',
  addressLocality: 'Lakshmipura (Bychaguppe)', addressRegion: 'Karnataka',
  postalCode: '562130', addressCountry: 'IN',
} as const;
const FARM_MAP = 'https://maps.app.goo.gl/g4B3om1YWpkZFgjU9';
const shippingDestination = { '@type': 'DefinedRegion', addressCountry: 'IN' };
const cappedRate = { '@type': 'MonetaryAmount', currency: 'INR', maxValue: OUTSIDE_STATE_SUBSIDIZED_FEE };
const duration = (minValue: number, maxValue: number) =>
  ({ '@type': 'QuantitativeValue', minValue, maxValue, unitCode: 'DAY' });
const handlingDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function merchantOrganizationSchema() {
  return {
    '@context': CONTEXT, '@type': 'OnlineStore', '@id': MERCHANT_ID,
    name: MERCHANT_BRAND, alternateName: 'Kamadhenu Farms', url: MERCHANT_ORIGIN,
    address: FARM_ADDRESS,
    // The published policy includes specific damage/incorrect-item remedies.
    // Link to the actual policy instead of declaring an unverified general return window.
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy', merchantReturnLink: MERCHANT_ORIGIN + '/refund-policy',
    },
    hasShippingService: {
      '@type': 'ShippingService', name: 'Standard India delivery',
      url: MERCHANT_ORIGIN + '/shipping-policy',
      description: 'For product subtotals of ₹999 or more before discounts, free delivery to eligible Karnataka PIN codes and ₹99 elsewhere in India. Below ₹999, delivery charges are calculated at checkout by PIN code and package weight.',
      handlingTime: {
        '@type': 'ServicePeriod', duration: duration(0, 1),
        businessDays: handlingDays.map(day => CONTEXT + '/' + day),
      },
      shippingConditions: {
        '@type': 'ShippingConditions', shippingDestination,
        orderValue: { '@type': 'MonetaryAmount', currency: 'INR', minValue: FREE_SHIPPING_THRESHOLD },
        shippingRate: cappedRate,
        transitTime: { '@type': 'ServicePeriod', duration: duration(1, 6) },
      },
    },
  };
}

export function farmLocalBusinessSchema() {
  return {
    '@context': CONTEXT, '@type': 'LocalBusiness', '@id': FARM_ID,
    name: 'Kamadhenu Farms', alternateName: MERCHANT_BRAND, url: MERCHANT_ORIGIN,
    url: MERCHANT_ORIGIN + '/', address: FARM_ADDRESS, telephone: '+919980114675', hasMap: FARM_MAP,
    description: 'Honey farm in Lakshmipura (Bychaguppe), Thavarekere, near Bengaluru, producing raw honey from its own bee colonies.',
    parentOrganization: { '@id': MERCHANT_ID },
    areaServed: { '@type': 'City', name: 'Bengaluru' },
    image: MERCHANT_ORIGIN + '/assets/opt/raw_honey_banner.webp',
    sameAs: [FARM_MAP, 'https://www.facebook.com/kamadhenu.farms/', 'https://www.instagram.com/kamadhenufarms.in/'],
  };
}

export function merchantProductSchema(offer: MerchantOffer, available: boolean, data?: ProductReviewData | null) {
  return {
    '@context': CONTEXT, '@type': 'Product', name: offer.title,
    '@id': offer.link + '#product', url: offer.link,
    description: offer.description, image: offer.imageLink, sku: offer.id, size: offer.size,
    ...(offer.groupId ? { inProductGroupWithID: offer.groupId } : {}),
    brand: { '@type': 'Brand', name: offer.brand },
    ...(data && data.count > 0 && data.average !== null ? {
      aggregateRating: { '@type': 'AggregateRating', ratingValue: data.average, reviewCount: data.count, bestRating: 5, worstRating: 1 },
      ...(data.reviews.some(r => r.author !== 'Verified customer') ? {
        review: data.reviews.filter(r => r.author !== 'Verified customer').map(r => ({
          '@type': 'Review', author: { '@type': 'Person', name: r.author }, datePublished: r.date.slice(0, 10),
          reviewBody: r.comment, reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
        })),
      } : {}),
    } : {}),
    offers: {
      '@type': 'Offer', url: offer.link, priceCurrency: 'INR', price: offer.price.toFixed(2),
      availability: CONTEXT + '/' + (available ? 'InStock' : 'OutOfStock'),
      itemCondition: CONTEXT + '/NewCondition',
      seller: { '@type': 'OnlineStore', '@id': MERCHANT_ID, name: MERCHANT_BRAND },
      // An individual item at/above the threshold qualifies for the capped fee.
      // Lower-price offers have variable shipping fees; don't invent a flat rate.
      ...(offer.price >= FREE_SHIPPING_THRESHOLD ? {
        shippingDetails: {
          '@type': 'OfferShippingDetails', shippingDestination, shippingRate: cappedRate,
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: duration(0, 1), transitTime: duration(1, 6),
          },
        },
      } : {}),
    },
  };
}

export function serializeMerchantSchema(schema: object): string {
  return JSON.stringify(schema).replace(/</g, '\\u003c');
}

// Canonical website identity and visible page breadcrumbs, with no invented ratings.
export function websiteSchema() {
  return { '@context': CONTEXT, '@type': 'WebSite', '@id': MERCHANT_ORIGIN + '/#website',
    url: MERCHANT_ORIGIN + '/', name: MERCHANT_BRAND, alternateName: 'Kamadhenu Farms',
    publisher: { '@id': MERCHANT_ID } };
}

export function honeyBreadcrumbSchema(offer?: MerchantOffer) {
  const items = [
    { name: 'Home', item: MERCHANT_ORIGIN + '/' },
    { name: 'Honey in Bengaluru', item: MERCHANT_ORIGIN + '/honey-in-bangalore' },
    ...(offer ? [{ name: offer.title, item: offer.link }] : []),
  ];
  return { '@context': CONTEXT, '@type': 'BreadcrumbList', itemListElement: items.map((item, i) => ({
    '@type': 'ListItem', position: i + 1, ...item,
  })) };
}
