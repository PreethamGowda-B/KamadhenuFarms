import fs from 'fs';
import path from 'path';
import { GalleryLightboxSection } from '@/components/home/GalleryLightboxSection';
import { FloatingFarmReel } from '@/components/home/FloatingFarmReel';
import { merchantOrganizationSchema, serializeMerchantSchema } from '@/lib/merchant-structured-data';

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
    htmlContent = htmlContent.replace('<section class="gallery" id="gallery">', '<section class="khf-experience-strip"><div class="khf-experience-inner"><div><span class="section-subtitle">Beyond the jar</span><h2>Discover the honey experience.</h2><p>Find your perfect honey, create a gift, and explore the journey from our farm to your home.</p></div><div class="khf-experience-links"><a href="/experience?view=guide">Find your honey <span aria-hidden="true">→</span></a><a href="/experience?view=gift">Build a gift <span aria-hidden="true">→</span></a><a href="/experience?view=club">Honey Club <span aria-hidden="true">→</span></a><a href="/experience?view=trace">Trace your jar <span aria-hidden="true">→</span></a></div></div></section><section class="gallery" id="gallery">');
    // Strip any nested <script> tags to prevent duplicate script execution
    htmlContent = htmlContent.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  } catch (e) {
    console.error('Failed to read index.html', e);
  }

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
      <link rel="stylesheet" href="/styles.css?v=farm-reviews-2" />
      <link rel="stylesheet" href="/farm-reel-dock.css?v=1" />
      <link rel="stylesheet" href="/premium-storefront-phase1.css?v=2" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeMerchantSchema(merchantOrganizationSchema()) }} />
      <div dangerouslySetInnerHTML={{ __html: beforeGalleryHtml }} />
      {galleryStartIdx !== -1 && galleryEndIdx !== -1 && <GalleryLightboxSection />}
      {afterGalleryHtml && <div dangerouslySetInnerHTML={{ __html: afterGalleryHtml }} />}
      <FloatingFarmReel />
      <link rel="preconnect" href="https://sdk.cashfree.com" />
      <script src="https://sdk.cashfree.com/js/v3/cashfree.js" async />
      <script src="/script.js?v=premium-experience-2" defer />
      <script src="/merchant-shop-link.js?v=1" defer />
      <script src="/product-review-links.js?v=1" defer />
    </>
  );
}
