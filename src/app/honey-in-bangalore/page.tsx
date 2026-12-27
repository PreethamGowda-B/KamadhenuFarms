import type { Metadata } from 'next';
import { merchantOffers, MERCHANT_BRAND } from '@/lib/merchant-catalog';
import { honeyBreadcrumbSchema, serializeMerchantSchema } from '@/lib/merchant-structured-data';

const title = 'Buy Pure Raw Honey in Bangalore | Kamadhenu Honey Farms';
const description = 'Looking for raw honey near Bengaluru? Learn about our Thavarekere honey farm, compare jar sizes, find our farm on Maps and check local and nationwide delivery.';

export const metadata: Metadata = {
  title, description, alternates: { canonical: '/honey-in-bangalore' },
  openGraph: { title, description, url: '/honey-in-bangalore', siteName: MERCHANT_BRAND, locale: 'en_IN', type: 'website', images: ['/assets/raw_honey_banner.jpg'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/assets/raw_honey_banner.jpg'] },
};

export default function BangaloreHoneyGuide() {
  const offers = merchantOffers([]).filter(offer => !offer.pendingPhotoReview);
  return (
    <main className="min-h-screen bg-[#faf6ed] text-[#29241c]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{__html: serializeMerchantSchema(honeyBreadcrumbSchema())}} />
      <header className="border-b border-[#e8ddc4] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <a href="/" className="font-bold text-[#805b18]">{MERCHANT_BRAND}</a>
          <a href="/#products" className="text-sm font-medium underline underline-offset-4">Shop all honey</a>
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-8 sm:py-14">
        <nav className="text-sm text-[#6c604b]" aria-label="Breadcrumb"><a href="/">Home</a> / Honey in Bengaluru</nav>
        <section className="grid items-center gap-8 lg:grid-cols-2">
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-[#805b18]">Our farm near Bengaluru · Established 2016</p>
            <h1 className="mb-5 text-4xl font-bold sm:text-5xl" style={{fontFamily:'var(--font-playfair), Georgia, serif'}}>Pure raw honey, straight from our farm near Bangalore</h1>
            <p className="mb-5 leading-relaxed">Kamadhenu Farms produces honey from its own bee colonies in Thavarekere on Magadi Main Road. Our raw honey is unheated and has no added sugar or artificial preservatives. Choose plain multi-floral honey or honey blended with dry fruits.</p>
            <a href="#jar-sizes" className="inline-block rounded-xl bg-[#a47620] px-5 py-3 font-semibold text-white hover:bg-[#805b18]">Browse honey sizes</a>
          </div>
          <img src="/assets/opt/raw_honey_banner.webp" width={800} height={560} alt="Kamadhenu Honey Farms raw honey" className="h-auto w-full rounded-3xl object-cover" />
        </section>
        <section id="jar-sizes">
          <h2 className="mb-4 text-2xl font-bold">Choose your honey and jar size</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {['p1','p2'].map(id => {
              const group = offers.filter(offer => offer.productId === id);
              return <article key={id} className="rounded-2xl border border-[#e8ddc4] bg-white p-6">
                <h3 className="mb-2 text-xl font-bold">{id === 'p1' ? 'Pure Raw Multi-Floral Honey' : 'Dry Fruits Honey'}</h3>
                <p className="mb-4 text-sm leading-relaxed">{id === 'p1' ? 'Raw honey from our own bee colonies. Enjoy it as a table honey.' : 'Raw honey blended with almonds, cashews, pistachios and walnuts. Contains tree nuts.'}</p>
                <div className="flex flex-wrap gap-2">{group.map(offer => <a key={offer.id} href={offer.path} className="rounded-lg border border-[#d8c59e] px-4 py-2 text-sm font-semibold text-[#805b18] hover:bg-[#f3e5c6]">{offer.size} jar – view product</a>)}</div>
              </article>;
            })}
          </div>
        </section>
        <section className="grid gap-5 md:grid-cols-2">
          <article className="rounded-2xl border border-[#e8ddc4] bg-white p-6">
            <h2 className="mb-3 text-2xl font-bold">Where is our honey farm?</h2>
            <address className="mb-4 not-italic leading-relaxed">Kamadhenu Farms<br/>Magadi Main Road, Cross, Thavarekere,<br/>Lakshmipura (Bychaguppe), Karnataka 562130</address>
            <p className="mb-4 text-sm">Contact us before visiting to confirm farm access and availability.</p>
            <a href="https://maps.app.goo.gl/g4B3om1YWpkZFgjU9" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#805b18] underline">View our farm on Google Maps</a>
          </article>
          <article className="rounded-2xl border border-[#e8ddc4] bg-white p-6">
            <h2 className="mb-3 text-2xl font-bold">Order honey for home delivery</h2>
            <p className="mb-3 leading-relaxed">Bengaluru urban and rural addresses typically have 1–2 business days of transit after dispatch. Delivery timelines depend on the destination and courier. Shipping charges are shown before payment.</p>
            <p className="mb-4 text-sm">For eligible product subtotals of ₹999 or more before discounts, delivery is free within Karnataka and ₹99 elsewhere in India.</p>
            <a href="/shipping-policy" className="font-semibold text-[#805b18] underline">Read our delivery policy</a>
          </article>
        </section>
        <section className="rounded-2xl border border-[#e8ddc4] bg-white p-6">
          <h2 className="mb-3 text-2xl font-bold">Questions about honey or bulk orders?</h2>
          <p className="mb-4">For product availability, delivery to your PIN code or bulk enquiries, speak directly with our farm team.</p>
          <a href="https://wa.me/919980114675" className="inline-block rounded-xl bg-[#805b18] px-4 py-3 font-semibold text-white">Contact us on WhatsApp</a>
        </section>
      </div>
      <footer className="mx-auto flex max-w-6xl flex-wrap gap-5 border-t border-[#e8ddc4] px-5 py-6 text-sm text-[#6c604b]">
        <a href="/">Home</a><a href="/#contact">Contact</a><a href="/shipping-policy">Shipping</a><a href="/refund-policy">Refund policy</a><a href="/privacy">Privacy</a>
      </footer>
    </main>
  );
}
