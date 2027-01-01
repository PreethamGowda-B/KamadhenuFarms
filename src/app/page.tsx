import type { Metadata } from 'next';
import fs from 'fs';
import path from 'path';
import { withHolidayStorefront } from '@/lib/holiday-storefront';
import { GalleryLightboxSection } from '@/components/home/GalleryLightboxSection';
import { FloatingFarmReel } from '@/components/home/FloatingFarmReel';
import { farmLocalBusinessSchema, merchantOrganizationSchema, serializeMerchantSchema, websiteSchema } from '@/lib/merchant-structured-data';

export const metadata: Metadata = {
  title: 'Pure Raw Honey in Bengaluru | Kamadhenu Honey Farms',
  description: 'Buy pure raw honey and dry fruits honey from our own bee colonies in Thavarekere, near Bengaluru. Choose 250g, 500g or 1kg jars and order online.',
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Pure Raw Honey in Bengaluru | Kamadhenu Honey Farms',
    description: 'Farm-fresh raw honey from our own bee boxes near Bengaluru. Shop pure raw and dry fruits honey.',
    url: '/', siteName: 'Kamadhenu Honey Farms', type: 'website', locale: 'en_IN',
    images: [{ url: '/assets/hero_honey.jpg', alt: 'Kamadhenu Honey Farms raw honey' }],
  },
  twitter: {
    card: 'summary_large_image', title: 'Pure Raw Honey in Bengaluru | Kamadhenu Honey Farms',
    description: 'Order raw honey and dry fruits honey direct from our Thavarekere farm near Bengaluru.',
    images: ['/assets/hero_honey.jpg'],
  },
};

export default function RootHomePage() {
  const htmlPath = path.join(process.cwd(), 'index.html');
  let htmlContent = '';

  try {
    htmlContent = fs.readFileSync(htmlPath, 'utf8');
    // Extract inner HTML inside <body>...</body> so Next.js renders full page
    const bodyMatch = htmlContent.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    if (bodyMatch && bodyMatch[1]) {
      htmlContent = bodyMatch[1];
    }
    // Keep review entry points with the shopper's own orders and the footer.
    htmlContent = htmlContent.replace('<div class="orders-items-container" id="customerOrdersContainer">', '<a href="/product-reviews" class="btn btn-outline" style="margin: 8px 16px; display: inline-flex;">Review your delivered purchases</a><a href="/experience?view=club" class="btn btn-outline" style="margin: 8px 16px; display: inline-flex;">Honey Club & rewards</a><div class="orders-items-container" id="customerOrdersContainer">');
    htmlContent = htmlContent.replace('<a href="/shipping-policy">Shipping Policy</a>', '<a href="/shipping-policy">Shipping Policy</a> <a href="/product-reviews">Product reviews</a>');
    // Shop is the primary storefront action. Preserve WhatsApp and existing destinations.
    htmlContent = htmlContent.replace(/(<div class="hero-buttons">)([\s\S]*?)(<\/div>)/, (_match, open, actions, close) => {
      const anchors = actions.match(/<a\b[\s\S]*?<\/a>/g);
      if (!anchors || anchors.length !== 2 || !anchors[1].includes('href="#products"')) return open + actions + close;
      const shop = anchors[1].replace('class="btn btn-glass" style="color: var(--luxury-charcoal); border-color: rgba(46,46,46,0.15)"', 'class="btn btn-gold"');
      const whatsapp = anchors[0].replace('class="btn btn-gold"', 'class="btn btn-glass"');
      return open + shop + whatsapp + close;
    });
    // Premium features are independent routes; all actual purchases use the established checkout.
    htmlContent = htmlContent.replace('<li><a href="/track-order">Track Order & Invoices</a></li>', '<li><a href="/track-order">Track Order & Invoices</a></li><li><a href="/experience?view=club">Honey Club</a></li><li><a href="/experience?view=gift">Honey Gifts</a></li><li><a href="/experience?view=trace">Trace Your Jar</a></li>');
    htmlContent = htmlContent.replace('<li><a href="/track-order">Track Order & Invoices</a></li>', '<li><a href="/track-order">Track Order & Invoices</a></li><li><a href="/retail-partners">Become a Retail Partner</a></li><li><a href="/find-a-store">Find a Store</a></li><li><a href="/retailer">Retailer Login</a></li>');
    // Strip any nested <script> tags to prevent duplicate script execution
    htmlContent = htmlContent.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  } catch (e) {
    console.error('Failed to read index.html', e);
  }

  htmlContent = withHolidayStorefront(htmlContent);
  const galleryStartToken = '<section class="gallery" id="gallery">';
  const galleryStartIdx = htmlContent.indexOf(galleryStartToken);
  const galleryEndIdx =
    galleryStartIdx !== -1 ? htmlContent.indexOf('</section>', galleryStartIdx) : -1;

  const beforeGalleryHtml =
    galleryStartIdx !== -1 && galleryEndIdx !== -1
      ? htmlContent.slice(0, galleryStartIdx)
      : htmlContent;
  const afterGalleryHtml =
    galleryStartIdx !== -1 && galleryEndIdx !== -1
      ? htmlContent.slice(galleryEndIdx + '</section>'.length)
      : '';

  return (
    <>
      <link rel="preload" as="script" href="/script.js?v=storefront-speed-1" />
      {/* Start the public stock read while the browser parses the storefront. */}
      <script id="storefront-stock" dangerouslySetInnerHTML={{ __html: `
        if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
          window.khfInitialStock = {
            started: performance.now(),
            response: fetch('/api/products/inventory', {
              cache: 'no-store', priority: 'low', signal: AbortSignal.timeout(8000)
            }).catch(() => null)
          };
        }
      ` }} />
      <link rel="stylesheet" href="/styles.css?v=mobile-shop-3" />
      <link rel="stylesheet" href="/farm-reel-dock.css?v=1" />
      <link rel="stylesheet" href="/premium-storefront-phase1.css?v=2" />
      <link rel="stylesheet" href="/premium-editorial-v3.css?v=1" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeMerchantSchema(merchantOrganizationSchema()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeMerchantSchema(farmLocalBusinessSchema()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeMerchantSchema(websiteSchema()) }} />
      <div dangerouslySetInnerHTML={{ __html: beforeGalleryHtml }} />
      {galleryStartIdx !== -1 && galleryEndIdx !== -1 && <GalleryLightboxSection />}
      {afterGalleryHtml && <div dangerouslySetInnerHTML={{ __html: afterGalleryHtml }} />}
      <FloatingFarmReel />
      <link rel="preconnect" href="https://sdk.cashfree.com" />
      <script id="cashfree-sdk" src="https://sdk.cashfree.com/js/v3/cashfree.js" async fetchPriority="low" />
      <script src="/script.js?v=storefront-speed-1" defer />
      <script src="/merchant-shop-link.js?v=1" defer />
      <script src="/product-review-links.js?v=1" defer />
    </>
  );
}

