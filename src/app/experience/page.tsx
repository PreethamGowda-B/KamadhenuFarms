import type { Metadata } from 'next';
import { readMerchantOffers } from '@/lib/merchant-inventory';
import { merchantOffers, type MerchantOffer } from '@/lib/merchant-catalog';
import Experience from './Experience';
import { webAiEnabled } from '@/lib/kmd-web-guide';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'The Honey Experience | Kamadhenu Honey Farms',
  description: 'Discover our farm, find your honey, build a gift, explore delivery plans, and look up your jar’s batch.',
  alternates: { canonical: '/experience' },
  robots: process.env.VERCEL_ENV === 'preview' ? { index: false, follow: false } : { index: true, follow: true },
};
export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const query = await searchParams;
  let offers: MerchantOffer[] = merchantOffers([]).map(o => ({ ...o, availability: 'out_of_stock' as const }));
  let stockAvailable = false;
  try { offers = await readMerchantOffers(); stockAvailable = true; } catch { /* Never advertise uncertain availability. */ }
  return <Experience offers={offers.filter(o => !o.pendingPhotoReview)} stockAvailable={stockAvailable}
    aiEnabled={webAiEnabled()} initialView={typeof query.view === 'string' ? query.view : 'discover'} initialBatch={typeof query.batch === 'string' ? query.batch : ''} />;
}
