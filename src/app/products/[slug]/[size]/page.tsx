import type { Metadata } from 'next';
import ProductGallery from './ProductGallery';
import { SeasonalPrice } from '@/components/SeasonalPrice';
import { PRODUCTS } from '@/lib/products';
import { notFound } from 'next/navigation';
import { merchantOffers, MERCHANT_BRAND } from '@/lib/merchant-catalog';
import { readMerchantOffers } from '@/lib/merchant-inventory';
import { merchantProductSchema, serializeMerchantSchema, honeyBreadcrumbSchema } from '@/lib/merchant-structured-data';
import BuyButton from './BuyButton';
import ProductReviews from '@/components/ProductReviews';
import { readProductReviews, type ProductReviewData } from '@/lib/product-reviews';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string; size: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, size } = await params;
  const offer = merchantOffers([]).find((o) => o.slug === slug && o.size === size);
  if (!offer) return { title: 'Product not found', robots: { index: false, follow: false } };
  const title = offer.title + ' | ' + MERCHANT_BRAND;
  const description = offer.pendingPhotoReview ? offer.description : `${offer.description} ${offer.size} jar from our Thavarekere farm near Bengaluru. Order online; delivery charges shown at checkout.`;
  return {
    title,
    description,
    ...(offer.pendingPhotoReview || process.env.VERCEL_ENV === 'preview' ? { robots: { index: false, follow: false } } : {}),
    alternates: { canonical: offer.link },
    openGraph: { title, description, url: offer.link, images: [offer.imageLink], siteName: MERCHANT_BRAND, locale: 'en_IN', type: 'website' },
    twitter: { card: 'summary_large_image', title, description, images: [offer.imageLink] },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug, size } = await params;
  const catalog = merchantOffers([]);
  const base = catalog.find((o) => o.slug === slug && o.size === size);
  if (!base) notFound();
  let inventoryUnavailable = false;
  let offers = catalog;
  try {
    offers = await readMerchantOffers();
  } catch {
    inventoryUnavailable = true;
  }
  const offer = offers.find((o) => o.slug === slug && o.size === size) ?? base;
  const available = !inventoryUnavailable && offer.availability === 'in_stock';
  let reviewData: ProductReviewData | null = null;
  try { reviewData = await readProductReviews(offer.productId, offer.size); } catch { /* Store remains available if reviews are temporarily unavailable. */ }
  const structured = merchantProductSchema(offer, available, reviewData);
  return (
    <main className="min-h-screen bg-[#faf6ed] text-[#29241c]">
      {!inventoryUnavailable && !offer.pendingPhotoReview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeMerchantSchema(structured) }} />}
      {!offer.pendingPhotoReview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeMerchantSchema(honeyBreadcrumbSchema(offer)) }} />}
      <header className="border-b border-[#e8ddc4] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <a href="/" className="text-lg font-bold text-[#805b18]">{MERCHANT_BRAND}</a>
          <a href="/#products" className="text-sm font-medium underline underline-offset-4">Shop all honey</a>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-[#6c604b]"><a href="/">Home</a> / <a href="/honey-in-bangalore">Honey in Bengaluru</a> / {offer.title}</nav>
        <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
          <ProductGallery key={offer.id} images={offer.pendingPhotoReview ? [offer.imagePath] : [...new Set([offer.imagePath, ...(PRODUCTS[offer.productId]?.images || []).map(src=>'/'+src.replace(/^\/+/,''))])]} title={offer.title} />
          <section className="rounded-3xl border border-[#e8ddc4] bg-white p-6 sm:p-9">
            <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-[#805b18]">{offer.brand}</p>
            <h1 className="mb-4 text-3xl font-bold sm:text-4xl" style={{fontFamily:'var(--font-playfair), Georgia, serif'}}>{offer.title}</h1>
            <p className="mb-6 text-base leading-relaxed text-[#5c5347]">{offer.description}</p>
            <p className="mb-2 text-sm font-semibold">Select jar size</p>
            <div className="mb-6 flex flex-wrap gap-2">
              {offers.filter((o) => o.productId === offer.productId).map((o) => (
                <a key={o.id} href={o.path} aria-current={offer.id === o.id ? 'page' : undefined}
                  className={'rounded-lg border px-4 py-2 text-sm font-semibold ' + (offer.id === o.id ? 'border-[#805b18] bg-[#f3e5c6] text-[#805b18]' : 'border-[#ddd2bc] bg-white')}>
                  {o.size}
                </a>
              ))}
            </div>
            <p className="mb-2 text-4xl font-bold text-[#805b18]"><SeasonalPrice price={offer.price} /></p>
            <p className="mb-4 text-sm text-[#655b4d]">Delivery charges calculated at checkout.</p>
            <p className={'mb-5 font-semibold ' + (available ? 'text-green-800' : 'text-[#855c25]')}>
              {inventoryUnavailable ? 'Availability temporarily unavailable. Please try again shortly.' : available ? 'In stock' : 'Currently out of stock'}
            </p>
            {available ? <BuyButton productId={offer.productId} size={offer.size} /> : <button disabled className="w-full rounded-xl bg-[#e8e2d7] px-6 py-4 font-semibold text-[#62594a]">Currently unavailable</button>}
            <p className="mt-4 text-sm text-[#655b4d]">Secure online payment via Cashfree. Free delivery in Karnataka on cart subtotals of ₹999 or more; ₹99 outside Karnataka for qualifying orders.</p>
            <div className="mt-6 grid gap-3 border-t border-[#e8ddc4] pt-5 sm:grid-cols-2">
              <a href="/experience?view=guide" className="rounded-xl border border-[#e8ddc4] p-3 text-sm font-semibold text-[#805b18]">Compare honey sizes →</a>
              <a href="/experience?view=gift" className="rounded-xl border border-[#e8ddc4] p-3 text-sm font-semibold text-[#805b18]">Build a honey gift →</a>
              <a href="/experience?view=trace" className="rounded-xl border border-[#e8ddc4] p-3 text-sm font-semibold text-[#805b18]">Trace your jar →</a>
              <a href="/experience?view=delivery" className="rounded-xl border border-[#e8ddc4] p-3 text-sm font-semibold text-[#805b18]">Explore delivery plans →</a>
            </div>
            <a href="/#products" className="mt-5 inline-block text-sm font-semibold text-[#805b18] underline">Explore our other products</a>
          </section>
        </div>
        <ProductReviews data={reviewData} productId={offer.productId} size={offer.size} />
      </div>
      <footer className="mx-auto flex max-w-6xl flex-wrap gap-5 border-t border-[#e8ddc4] px-5 py-6 text-sm text-[#6c604b]">
        <a href="/#contact">Contact our farm</a><a href="/shipping-policy">Shipping policy</a><a href="/refund-policy">Refund policy</a><a href="/terms">Terms of service</a><a href="/privacy">Privacy policy</a>
      </footer>
    </main>
  );
}
