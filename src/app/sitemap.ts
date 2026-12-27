import type { MetadataRoute } from 'next';
import { merchantOffers, MERCHANT_ORIGIN } from '../lib/merchant-catalog';

// Include only public, indexable pages; never enumerate order, account, or admin URLs.
const PUBLIC_PATHS = [
  '/',
  '/shipping-policy',
  '/refund-policy',
  '/privacy',
  '/terms',
  '/careers',
  '/experience',
  '/honey-in-bangalore',
];

export default function sitemap(): MetadataRoute.Sitemap {
  if (process.env.VERCEL_ENV === 'preview') return [];
  const productPaths = merchantOffers([])
    .filter((offer) => !offer.pendingPhotoReview)
    .map((offer) => offer.path);

  return [...new Set([...PUBLIC_PATHS, ...productPaths])].map((path) => ({
    url: new URL(path, MERCHANT_ORIGIN).href,
  }));
}
