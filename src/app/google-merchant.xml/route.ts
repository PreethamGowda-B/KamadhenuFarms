import { merchantFeed } from '@/lib/merchant-catalog';
import { readMerchantOffers } from '@/lib/merchant-inventory';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const offers = await readMerchantOffers();
    return new Response(merchantFeed(offers), {
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'public, s-maxage=60, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Merchant catalog inventory read failed:', error);
    return new Response('Product inventory is temporarily unavailable. Please retry.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '300' },
    });
  }
}
