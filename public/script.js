/* Instant Preloader Removal and body scroll unlock to guarantee immediate scrolling */
(function removePreloaderFast() {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.remove('overflow-hidden');
    document.body.classList.remove('overflow-hidden');
    document.body.style.overflow = '';
  }
  const p = document.getElementById('preloader') || document.querySelector('.preloader');
  if (p) {
    p.style.display = 'none';
    p.style.opacity = '0';
    p.style.visibility = 'hidden';
    p.style.pointerEvents = 'none';
    if (p.parentNode) p.parentNode.removeChild(p);
  }
})();

// Keep recovery armed before Cashfree opens: redirect-mode checkout may never
// resolve its SDK promise, and Android can restore this page from BFCache.
function watchCashfreeReturn(browser, doc, { isCurrent, onForeground, onRestore }) {
  let disposed = false;
  let departed = false;
  let restored = false;
  let timer = null;
  let generation = 0;
  const clearTimer = () => {
    if (timer !== null) browser.clearTimeout(timer);
    timer = null;
  };
  const dispose = () => {
    disposed = true;
    clearTimer();
    browser.removeEventListener('blur', leave);
    browser.removeEventListener('pagehide', leave);
    browser.removeEventListener('pageshow', pageshow);
    browser.removeEventListener('focus', foreground);
    doc.removeEventListener('visibilitychange', visibility);
  };
  const leave = () => {
    generation++;
    departed = true;
    clearTimer();
  };
  const foreground = () => {
    if (disposed || doc.visibilityState === 'hidden' || !departed) return;
    if (!isCurrent()) { dispose(); return; }
    departed = false;
    if (restored) {
      dispose();
      onRestore();
      return;
    }
    // UPI apps can return before the bank/provider has finished reporting.
    // Only look for verified success here; never interrupt an open gateway
    // or offer a retry just because the bank response has not arrived yet.
    let checks = 0;
    const run = ++generation;
    const check = async () => {
      timer = null;
      if (disposed || !isCurrent() || doc.visibilityState === 'hidden') return;
      let paid = false;
      try { paid = await onForeground(); } catch (_) {}
      if (disposed || generation !== run) return;
      if (paid || !isCurrent()) { dispose(); return; }
      if (!departed && doc.visibilityState !== 'hidden' && ++checks < 4) {
        timer = browser.setTimeout(check, 2000);
      }
    };
    void check();
  };
  const visibility = () => {
    if (doc.visibilityState === 'hidden') leave();
    else foreground();
  };
  const pageshow = (event) => {
    if (!event.persisted) return;
    // The original merchant page has actually been restored by browser Back.
    // Unlike ordinary focus, this can safely enter the normal verification UI.
    restored = true;
    departed = true;
    foreground();
  };
  browser.addEventListener('blur', leave);
  browser.addEventListener('pagehide', leave);
  browser.addEventListener('pageshow', pageshow);
  browser.addEventListener('focus', foreground);
  doc.addEventListener('visibilitychange', visibility);
  return dispose;
}

// Cashfree modal callbacks can be delayed or missed after an external UPI
// handoff. Observe committed payment state while the merchant page is visible.
// Polling never interprets a pending/error response as a cancelled payment.
function watchCashfreeSettlement(browser, doc, { isCurrent, checkConfirmed }) {
  let stopped = false;
  let running = false;
  let remaining = 36;
  let timer = null;
  const clearTimer = () => {
    if (timer !== null) browser.clearTimeout(timer);
    timer = null;
  };
  const stop = () => {
    stopped = true;
    clearTimer();
    doc.removeEventListener('visibilitychange', visibility);
  };
  const schedule = (delay = 6000) => {
    if (stopped || running || timer !== null) return;
    if (!isCurrent() || remaining <= 0) { stop(); return; }
    if (doc.visibilityState === 'hidden') return;
    timer = browser.setTimeout(check, delay);
  };
  const check = async () => {
    timer = null;
    if (stopped || !isCurrent() || remaining <= 0) { stop(); return; }
    if (doc.visibilityState === 'hidden' || running) return;
    running = true;
    remaining--;
    let paid = false;
    try { paid = await checkConfirmed(); } catch (_) {}
    running = false;
    if (paid || !isCurrent()) stop();
    else schedule();
  };
  const visibility = () => {
    if (doc.visibilityState === 'hidden') clearTimer();
    else { clearTimer(); schedule(0); }
  };
  doc.addEventListener('visibilitychange', visibility);
  schedule();
  return stop;
}

// The SDK's promise may resolve before a UPI/in-app browser redirect. Only
// documented completion/close signals justify starting normal verification.
function classifyCashfreeModalResult(result) {
  if (result?.redirect) return 'REDIRECT';
  if (result?.paymentDetails) return 'COMPLETED';
  if (result?.error) return 'CLOSED';
  return 'UNKNOWN';
}

function initKamadhenuApp() {
  const escapeHtml = (val) => {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };
  const sanitizeUrl = (raw) => {
    if (!raw || typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
    try {
      const parsed = new URL(trimmed, window.location.origin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch (_) {}
    return '';
  };

  if (typeof document !== 'undefined') {
    document.body.classList.add('loaded');
    document.documentElement.classList.remove('overflow-hidden');
    document.body.classList.remove('overflow-hidden');
    document.body.style.overflow = '';
  }

  // Guard against duplicate script initialization & duplicate DOM event bindings
  if (typeof window !== 'undefined' && window.__KAMADHENU_INITIALIZED__) {
    console.warn('⚠️ [Kamadhenu Farms] DOM listeners already initialized. Ensuring reveals active.');
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('active'));
    return;
  }
  if (typeof window !== 'undefined') {
    window.__KAMADHENU_INITIALIZED__ = true;
  }

  // Global App State
  let cart = [];
  try {
    cart = JSON.parse(localStorage.getItem('kamadhenu_cart')) || [];
  } catch (_) {
    cart = [];
  }
  let wishlist = JSON.parse(localStorage.getItem('kamadhenu_wishlist')) || [];
  const festiveCode = document.documentElement.dataset.festiveCode || '';
  const festiveActive = () => {
    const now = Date.now();
    return Boolean(festiveCode) && now >= Date.parse(document.documentElement.dataset.festiveStart || '') &&
      now < Date.parse(document.documentElement.dataset.festiveEnd || '');
  };
  let currentCoupon = festiveActive() ? festiveCode : null;
  const holidaySaving = price => Math.round(price * Number(document.documentElement.dataset.festivePercent) / 100);
  const jarPrice = (price, saving = holidaySaving(price)) => festiveActive()
    ? `<del>₹${price}</del> ₹${price - saving} <small>Save ₹${saving}</small>`
    : `₹${price}`;
  const playFestiveCartScene = (product, onComplete) => {
    try {
      return festiveActive() && window.KHFFestive?.collect({
        ...product, image: getOptimizedProductMedia(product.image, true)
      }, onComplete) === true;
    }
    catch (_) { return false; } // Visual effects must never block shopping.
  };
  let isCheckoutSubmitting = false;
  let activeCashfreeLaunch = null;
  let activeCashfreeStatusCheck = null;

  // Request timeout wrapper to protect against network drops and freezing
  const fetchWithTimeout = async (url, options = {}, timeoutMs = 12000) => {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal
      });
      clearTimeout(timerId);
      return response;
    } catch (err) {
      clearTimeout(timerId);
      if (err.name === 'AbortError') {
        throw new Error('Connection timed out. Please check your network and try again.');
      }
      throw err;
    }
  };

  // Retain the order reference until authoritative confirmation or an explicit terminal outcome.
  const readPendingPayment = () => {
    try {
      const orderNumber = localStorage.getItem('kamadhenu_pending_order');
      if (!orderNumber) return null;
      let retryOrder = null;
      try { retryOrder = JSON.parse(localStorage.getItem('kamadhenu_checkout_draft') || '{}')?.activeRetryOrder; } catch {}
      return { orderNumber, orderAccessToken: retryOrder?.orderNumber === orderNumber ? retryOrder.orderAccessToken : '' };
    } catch { return null; }
  };
  const redirectToPendingPayment = (orderNumber, token = '', completedCallback = false) => {
    if (!orderNumber) return;
    try {
      localStorage.setItem('kamadhenu_pending_order', orderNumber);
      localStorage.setItem('kamadhenu_pending_order_time', String(Date.now()));
      localStorage.setItem('kamadhenu_last_order', orderNumber);
    } catch {}
    const params = new URLSearchParams({ orderNumber, status: 'pending' });
    if (completedCallback) params.set('attempted', '1');
    if (token) params.set('token', token);
    window.location.href = '/order-confirmation?' + params.toString();
  };

  // Automatic reconciliation for mobile payments (e.g. after customer returns from PhonePe/GPay app)
  const checkPendingOrderReconciliation = async (activeOrderNumber = '', readOnly = false) => {
    // Only the watcher for the exact order being opened may reconcile that
    // order while checkout is submitting. Ordinary background checks cannot.
    if (isCheckoutSubmitting && !activeOrderNumber) return false;
    const urlParams = new URLSearchParams(window.location.search);
    const checkoutStatusParam = (urlParams.get('checkoutStatus') || '').toLowerCase();
    if (['cancelled', 'failed', 'not_started'].includes(checkoutStatusParam)) return false;
    const pending = readPendingPayment();
    const pendingOrder = pending?.orderNumber;
    if (!pendingOrder || (activeOrderNumber && activeOrderNumber !== pendingOrder)) return false;
    if (window._isReconcilingPendingOrder) return false;
    window._isReconcilingPendingOrder = true;
    try {
      // While Cashfree still owns the interaction, check only the settled DB
      // invoice (webhook-confirmed). Never mark an active modal attempt failed.
      const invoiceParams = new URLSearchParams({ orderNumber: pendingOrder });
      if (pending.orderAccessToken) invoiceParams.set('token', pending.orderAccessToken);
      const verifyRes = readOnly
        ? await fetchWithTimeout('/api/orders/invoice?' + invoiceParams.toString(), {
            cache: 'no-store', headers: { 'Cache-Control': 'no-cache' }
          }, 8000)
        : await fetchWithTimeout('/api/checkout/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderNumber: pendingOrder, token: pending?.orderAccessToken || undefined })
          }, 8000);
      const data = await verifyRes.json();
      // Do not redirect/clear a different or newer order.
      if ((isCheckoutSubmitting && !activeOrderNumber) || readPendingPayment()?.orderNumber !== pendingOrder) return false;
      if (verifyRes.ok && data.success && data.order?.orderNumber === pendingOrder && ['PAID', 'COD_ADVANCE_PAID', 'COD_BALANCE_PENDING', 'FULLY_PAID'].includes(data.order.paymentStatus)) {
        localStorage.removeItem('kamadhenu_pending_order');
        localStorage.removeItem('kamadhenu_pending_order_time');
        localStorage.removeItem('kamadhenu_checkout_draft');
        try {
          const storedCart = JSON.parse(localStorage.getItem('kamadhenu_cart') || '[]');
          const bought = data.order.items || [];
          // Do not erase a new cart when an older payment is reconciled.
          const cartKeys = storedCart.map(i => i.id + ':' + i.size + ':' + Number(i.qty)).sort();
          const boughtKeys = bought.map(i => i.productId + ':' + i.weightVariant + ':' + Number(i.quantity)).sort();
          if (boughtKeys.length && bought.every(i => i.productId) && JSON.stringify(cartKeys) === JSON.stringify(boughtKeys)) {
            localStorage.setItem('kamadhenu_cart', '[]');
          }
        } catch (cartErr) {}
        localStorage.setItem('kamadhenu_last_order', pendingOrder);
        window.location.replace(`/order-confirmation?orderNumber=${encodeURIComponent(pendingOrder)}${pending?.orderAccessToken ? '&token=' + encodeURIComponent(pending.orderAccessToken) : ''}`);
        return true;
      }
      // An unresolved payment is not a failed payment; preserve its reference.
      return false;
    } catch (e) {
      return false;
    } finally {
      window._isReconcilingPendingOrder = false;
    }
  };

  // Fresh loads and restored pages (including Back from a hosted checkout).
  checkPendingOrderReconciliation();
  window.addEventListener('focus', () => { if (document.visibilityState !== 'hidden') void checkPendingOrderReconciliation(); });
  window.addEventListener('pageshow', (event) => { if (event.persisted) void checkPendingOrderReconciliation(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkPendingOrderReconciliation();
  });

  // Brand Configuration
  const PRIMARY_WHATSAPP = '919980114675';
  
  // Product Config Database (Price by size)
  const productDatabase = {
    'p1': {
      id: 'p1',
      name: 'Pure Raw Honey',
      subtitle: 'Direct From Our Bee Boxes',
      category: 'raw',
      stockStatus: 'IN_STOCK',
      restockDays: 3,
      canPreorder: false,
      badgeText: 'Farm Harvest',
      baseDesc: 'Raw, unheated honey harvested from our beekeeping farm in Taverekere, Bangalore South.',
      features: [
        'Raw & Unheated',
        'Zero Added Sugar, Syrups or Adulterants',
        'Rich in Live Enzymes, Pollen & Antioxidants',
        'Harvested & Bottled at Farm Origin'
      ],
      highlights: ['Raw & Pure', 'No Added Sugar', 'Live Enzymes'],
      prices: {
        '250g': 250,
        '500g': 449,
        '1kg': 849
      },
      image: 'assets/raw_honey.jpg',
      images: [
        'assets/raw_honey.jpg',
        'assets/raw_honey_banner.jpg',
        'assets/raw_honey_pour.jpg',
        'assets/raw_honey_details.jpg',
        'assets/raw_honey_overhead.jpg'
      ],
      placeholderIcon: `
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 013 12c0-.778.099-1.533.284-2.253" />
        </svg>
      `
    },
    'p2': {
      id: 'p2',
      name: 'Dry Fruits Honey',
      subtitle: 'Premium Dry Fruit Infusion',
      category: 'infused',
      stockStatus: 'IN_STOCK',
      restockDays: 3,
      canPreorder: false,
      badgeText: 'Deluxe Fusion',
      baseDesc: 'Artisanal fusion of raw honey with almonds, cashews, pistachios, and walnuts. Contains tree nuts.',
      features: [
        'Crisp California Almonds & Crunchy Cashews',
        'Packed with Brain-Healthy Walnuts & Pistachios',
        'Soaked in Pure & Natural Raw Forest Honey',
        'Daily Energy, Stamina & Immunity Booster'
      ],
      highlights: ['Premium Nuts', 'High Protein', 'Immunity Boost'],
      prices: {
        '250g': 449,
        '500g': 699,
        '1kg': 1199
      },
      image: 'assets/dry_fruits_honey_details.jpg',
      images: [
        'assets/dry_fruits_honey_details.jpg',
        'assets/dry_fruits_honey_back.jpg',
        'assets/dry_fruits_honey_landscape.jpg',
        'assets/dry_fruits_honey.jpg'
      ],
      placeholderIcon: `
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.048 8.287 8.287 0 009 9.6a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z" />
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 18a3.75 3.75 0 00.495-7.467 5.99 5.99 0 00-1.925 3.546 5.974 5.974 0 01-2.133-1A3.75 3.75 0 0012 18z" />
        </svg>
      `
    },
    'p3': {
      id: 'p3',
      name: 'Bee-Crafted Honey Comb Jar',
      subtitle: 'Built by Bees. Not by Machines.',
      category: 'honeycomb',
      stockStatus: 'IN_STOCK',
      restockDays: 0,
      canPreorder: false,
      badgeText: 'Most Innovative',
      baseDesc: 'A unique innovation where bees naturally build honeycomb directly inside a glass jar and fill it with pure raw honey.',
      features: [
        'Bees Build Comb Directly Inside Glass Jar',
        'Zero Extraction & Zero Processing Touch',
        '100% Edible Raw Comb & Pure Honey Nectar',
        'Truly Unique Single-Hive Collector Experience'
      ],
      highlights: ['Jar-Built Comb', 'Untouched', '100% Edible'],
      prices: {
        '500g': 749
      },
      image: 'assets/ChatGPT Image Jun 13, 2026, 07_29_45 PM.png',
      images: [
        'assets/ChatGPT Image Jun 13, 2026, 07_29_45 PM.png',
        'assets/ChatGPT Image Jun 13, 2026, 07_31_52 PM.png',
        'assets/ChatGPT Image Jun 13, 2026, 07_36_11 PM.png',
        'assets/ChatGPT Image Jun 13, 2026, 07_51_53 PM.png',
        'assets/ChatGPT Image Jun 13, 2026, 07_54_12 PM.png'
      ],
      placeholderIcon: `
        <svg viewBox="0 0 100 100" class="luxury-jar-svg">
          <path d="M35,25 Q35,20 40,20 L60,20 Q65,20 65,25 L65,30 L35,30 Z" fill="none" stroke="var(--primary-gold)" stroke-width="2" />
          <rect x="30" y="30" width="40" height="8" rx="2" fill="none" stroke="var(--primary-gold)" stroke-width="2" />
          <path d="M30,38 Q30,48 25,60 Q20,80 30,85 L70,85 Q80,80 75,60 Q70,48 70,38 Z" fill="none" stroke="var(--primary-gold)" stroke-width="2" />
        </svg>
      `
    },
    'p4': {
      id: 'p4',
      name: 'Honey Cake',
      subtitle: 'Straight From The Hive.',
      category: 'honeycomb',
      stockStatus: 'IN_STOCK',
      restockDays: 0,
      canPreorder: false,
      badgeText: 'Pure Apiary Comb',
      baseDesc: 'Fresh honeycomb harvested directly from active bee colonies, packed carefully to preserve living enzymes and rich aroma.',
      features: [
        'Cut Straight From Active Colony Frames',
        'Loaded with Propolis, Royal Jelly & Pollen',
        'Chewy, Nutrient-Rich Edible Honeycomb',
        'Raw Honey Direct From the Farm'
      ],
      highlights: ['Hive Fresh', 'Propolis Rich', 'Pure Wax Comb'],
      prices: {
        '500g': 1199
      },
      image: 'assets/opt/chatgpt_image_jun_13_2026_07_39_22_pm.webp',
      images: [
        'assets/opt/chatgpt_image_jun_13_2026_07_39_22_pm.webp',
        'assets/opt/chatgpt_image_jun_13_2026_07_42_34_pm.webp',
        'assets/opt/chatgpt_image_jun_13_2026_07_43_33_pm.webp',
        'assets/opt/chatgpt_image_jun_13_2026_07_46_15_pm.webp',
        'assets/opt/chatgpt_image_jun_13_2026_07_47_14_pm.webp'
      ],
      placeholderIcon: `
        <svg viewBox="0 0 100 100" class="luxury-box-svg">
          <polygon points="50,15 80,30 80,65 50,80 20,65 20,30" fill="none" stroke="var(--primary-gold)" stroke-width="2" />
        </svg>
      `
    }
  };

  // Sanitize and ensure 100% authoritative pricing & valid quantities in cart
  const sanitizeCart = (rawCart) => {
    if (!Array.isArray(rawCart)) return [];
    return rawCart
      .filter(item => item && item.id && productDatabase[item.id])
      .map(item => {
        const dbp = productDatabase[item.id];
        const validSize = (item.size && dbp.prices && dbp.prices[item.size])
          ? item.size
          : Object.keys(dbp.prices)[0];
        const authoritativePrice = dbp.prices[validSize];
        const validQty = Math.max(1, parseInt(item.qty, 10) || 1);
        return {
          id: item.id,
          name: dbp.name,
          size: validSize,
          price: authoritativePrice,
          qty: validQty,
          img: dbp.image || item.img
        };
      });
  };

  cart = sanitizeCart(cart);

  /* ==========================================================================
     Global Toast Notification Manager
     ========================================================================== */
  let globalToastTimer = null;
  const showToast = (titleOrMessage, subtitleText = '', variant = 'success') => {
    try {
      const toast = document.getElementById('cart-celebration-toast');
      if (!toast) return;

      const titleEl = toast.querySelector('.toast-title');
      const subEl = toast.querySelector('.toast-subtitle');
      const iconEl = toast.querySelector('.toast-icon-wrap');
      const progressBar = toast.querySelector('.toast-progress-bar');

      const normalizedVariant =
        variant === 'warning' || variant === 'error' || variant === 'info' ? variant : 'success';
      toast.setAttribute('data-variant', normalizedVariant);

      const defaultTitles = {
        success: 'Added to Cart',
        warning: 'Payment Cancelled',
        error: 'Payment Notice',
        info: 'Notice',
      };
      const variantIcons = {
        success: '🍯',
        warning: '⚠️',
        error: '✕',
        info: 'ℹ️',
      };

      if (iconEl) iconEl.textContent = variantIcons[normalizedVariant];

      if (subtitleText) {
        if (titleEl) titleEl.textContent = titleOrMessage;
        if (subEl) subEl.textContent = subtitleText;
      } else {
        if (titleEl) titleEl.textContent = defaultTitles[normalizedVariant];
        if (subEl) subEl.textContent = titleOrMessage;
      }

      toast.className = 'toast-hidden';
      if (progressBar) progressBar.classList.remove('toast-progress-shrink');

      requestAnimationFrame(() => {
        toast.className = 'toast-show';
        if (progressBar) progressBar.classList.add('toast-progress-shrink');
      });

      if (globalToastTimer) clearTimeout(globalToastTimer);
      const durationMs = normalizedVariant === 'warning' || normalizedVariant === 'error' ? 4200 : 3200;
      globalToastTimer = setTimeout(() => {
        toast.className = 'toast-hidden';
      }, durationMs);

      toast.onclick = () => {
        clearTimeout(globalToastTimer);
        toast.className = 'toast-hidden';
      };
    } catch (err) {
      console.warn('Toast display error:', err);
    }
  };
  window.showToast = showToast;

  // Coupons Database (single source of truth for static client-side preview)
  const validCoupons = {
    'KHF-OFF': { type: 'percent', value: 5, eligibleProductIds: ['p1', 'p2'], minEligibleKg: 1 },
    ...(festiveCode ? { [festiveCode]: { type: 'percent', value: Number(document.documentElement.dataset.festivePercent) || 10 } } : {})
  };

  function getCartItemWeightKg(item) {
    const qty = Math.max(1, parseInt(String(item.qty ?? item.quantity ?? 1), 10) || 1);
    const variant = String(item.size ?? item.weightVariant ?? '').toLowerCase();
    let unitKg = 0.5;
    if (variant.includes('250')) unitKg = 0.25;
    else if (variant.includes('500')) unitKg = 0.5;
    else if (variant.includes('1kg') || variant.includes('1000')) unitKg = 1.0;
    return unitKg * qty;
  }

  /**
   * Single shared coupon discount calculator used by both Cart and Checkout Summary.
   * Enforces per-product-ID eligibility, minimum eligible weight, and prevents double-discounting.
   */
  function calculateCouponDiscount(items, couponCode) {
    const subtotal = items.reduce((sum, item) => sum + (item.price * item.qty), 0);
    if (!couponCode || !validCoupons[couponCode] || (couponCode === festiveCode && !festiveActive())) {
      return { valid: false, ineligibleOnly: false, belowMinWeight: false, eligibleWeightKg: 0, minEligibleKg: 0, isPartial: false, subtotal, eligibleSubtotal: 0, discount: 0 };
    }

    const codeData = validCoupons[couponCode];
    let eligibleSubtotal = subtotal;
    let eligibleWeightKg = 0;
    let isPartial = false;

    if (Array.isArray(codeData.eligibleProductIds) && codeData.eligibleProductIds.length > 0) {
      const allowed = new Set(codeData.eligibleProductIds);
      eligibleSubtotal = items.reduce((sum, item) => {
        if (!allowed.has(item.id)) return sum;
        eligibleWeightKg += getCartItemWeightKg(item);
        return sum + (item.price * item.qty);
      }, 0);
      eligibleWeightKg = Math.round(eligibleWeightKg * 100) / 100;

      if (items.length > 0 && eligibleSubtotal <= 0) {
        return { valid: false, ineligibleOnly: true, belowMinWeight: false, eligibleWeightKg: 0, minEligibleKg: codeData.minEligibleKg || 0, isPartial: false, subtotal, eligibleSubtotal: 0, discount: 0 };
      }

      if (codeData.minEligibleKg && items.length > 0 && eligibleWeightKg < codeData.minEligibleKg) {
        return { valid: false, ineligibleOnly: false, belowMinWeight: true, eligibleWeightKg, minEligibleKg: codeData.minEligibleKg, isPartial: false, subtotal, eligibleSubtotal, discount: 0 };
      }

      isPartial = items.length > 0 && eligibleSubtotal < subtotal;
    }

    let discount = 0;
    if (eligibleSubtotal > 0) {
      if (codeData.type === 'percent') {
        discount = Math.round(eligibleSubtotal * (codeData.value / 100));
      } else if (codeData.type === 'fixed') {
        discount = Math.min(eligibleSubtotal, codeData.value);
      }
    }

    return {
      valid: true,
      ineligibleOnly: false,
      belowMinWeight: false,
      eligibleWeightKg,
      minEligibleKg: codeData.minEligibleKg || 0,
      isPartial,
      subtotal,
      eligibleSubtotal,
      discount: Math.max(0, Math.min(eligibleSubtotal, discount))
    };
  }

  // Simulated Tracker Database
  const trackingDatabase = {
    'KM-1029': {
      status: 'out-for-delivery',
      name: 'Nikhil R.',
      date: 'May 29, 2026',
      steps: ['received', 'packed', 'shipped', 'out-for-delivery']
    },
    'KM-4829': {
      status: 'packed',
      name: 'Shreeya S.',
      date: 'May 28, 2026',
      steps: ['received', 'packed']
    },
    'KM-7301': {
      status: 'shipped',
      name: 'Aditya K.',
      date: 'May 29, 2026',
      steps: ['received', 'packed', 'shipped']
    }
  };

  /* ==========================================================================
     DOM Selection Elements
     ========================================================================== */
  const header = document.querySelector('header');
  const hamburger = document.querySelector('.hamburger');
  const mobileNav = document.querySelector('.mobile-nav');
  const mobileNavLinks = document.querySelectorAll('.mobile-nav ul li a');
  
  // Overlays / Modals
  const cartOverlay = document.getElementById('cartOverlay');
  const cartDrawer = document.getElementById('cartDrawer');
  const checkoutModalOverlay = document.getElementById('checkoutModalOverlay');
  const trackerModalOverlay = document.getElementById('trackerModalOverlay');
  
  // Triggers
  const openCartBtns = document.querySelectorAll('.open-cart-btn');
  const closeCartBtn = document.getElementById('closeCartBtn');
  const openTrackerBtns = document.querySelectorAll('.open-tracker-btn');
  const closeTrackerBtn = document.getElementById('closeTrackerBtn');
  const closeCheckoutBtn = document.getElementById('closeCheckoutBtn');
  
  // Counters
  const cartBadgeCounts = document.querySelectorAll('.cart-count');
  const wishlistBadgeCounts = document.querySelectorAll('.wishlist-count');
  
  // Cart Content
  const cartItemsContainer = document.getElementById('cartItems');
  const cartSubtotalEl = document.getElementById('cartSubtotal');
  const cartDiscountRow = document.getElementById('cartDiscountRow');
  const cartDiscountEl = document.getElementById('cartDiscount');
  const cartTotalEl = document.getElementById('cartTotal');
  const couponInput = document.getElementById('couponInput');
  const applyCouponBtn = document.getElementById('applyCouponBtn');
  const couponFeedback = document.getElementById('couponFeedback');
  const checkoutBtn = document.getElementById('checkoutBtn');

  // Checkout Data Elements
  const checkoutSummaryItems = document.getElementById('checkoutSummaryItems');
  const checkoutSubtotalEl = document.getElementById('checkoutSubtotal');
  const checkoutDiscountRow = document.getElementById('checkoutDiscountRow');
  const checkoutDiscountEl = document.getElementById('checkoutDiscount');
  const checkoutTotalEl = document.getElementById('checkoutTotal');
  const checkoutForm = document.getElementById('checkoutForm');
  const checkoutSubmitBtn = document.getElementById('checkoutSubmitBtn');
  
  // Product Grid Controls
  const productGrid = document.getElementById('productGrid');
  const productSearch = document.getElementById('productSearch');
  const filterTabs = document.querySelectorAll('.filter-tab');

  // FAQ Accordion Items
  const faqItems = document.querySelectorAll('.faq-item');

  // Gallery Elements
  const galleryTabs = document.querySelectorAll('.gallery-tab');
  const galleryItems = document.querySelectorAll('.gallery-item');


  /* ==========================================================================
     Unified High-Performance Scroll Manager (Single rAF Tick, Hardware Composited)
     ========================================================================== */
  const backToTopBtn = document.getElementById('backToTopBtn');
  const heroMedia = document.querySelector('.hero-media');
  const heroContent = document.querySelector('.hero-content');

  let isScrollScheduled = false;
  let lastScrolledState = null;
  let lastBackToTopState = null;
  const handleScrollThrottled = () => {
    if (!isScrollScheduled) {
      window.requestAnimationFrame(() => {
        const scrollY = window.scrollY;
        // 1. Header scrolled state (only touch DOM on threshold state changes)
        if (header) {
          const isScrolled = scrollY > 40;
          if (isScrolled !== lastScrolledState) {
            header.classList.toggle('scrolled', isScrolled);
            lastScrolledState = isScrolled;
          }
        }
        // 2. Back to top button visibility (only touch DOM on threshold state changes)
        if (backToTopBtn) {
          const isTopVisible = scrollY > 600;
          if (isTopVisible !== lastBackToTopState) {
            backToTopBtn.classList.toggle('visible', isTopVisible);
            lastBackToTopState = isTopVisible;
          }
        }
        // 3. Hero subtle parallax using translate3d for GPU compositor execution on desktop
        if (window.innerWidth >= 992 && scrollY < window.innerHeight) {
          if (heroMedia) {
            heroMedia.style.transform = `translate3d(0, ${(scrollY * 0.12).toFixed(1)}px, 0)`;
          }
          if (heroContent) {
            heroContent.style.transform = `translate3d(0, ${(scrollY * 0.04).toFixed(1)}px, 0)`;
            heroContent.style.opacity = Math.max(0, 1 - (scrollY / (window.innerHeight * 0.85))).toFixed(2);
          }
        }
        isScrollScheduled = false;
      });
      isScrollScheduled = true;
    }
  };
  window.addEventListener('scroll', handleScrollThrottled, { passive: true });

  // Mobile Hamburger toggling (Global & Delegated)
  // Mobile Hamburger toggling (Global & Delegated) with 350ms cooldown guard
  let lastNavToggleTime = 0;
  window.toggleMobileNav = function(e) {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const now = Date.now();
    if (now - lastNavToggleTime < 350) return;
    lastNavToggleTime = now;

    const hamburgerEl = document.querySelector('.hamburger, #navHamburger');
    const mobileNavEl = document.querySelector('.mobile-nav, #mobileNavMenu');
    if (mobileNavEl) {
      const isOpen = mobileNavEl.classList.contains('active');
      if (!isOpen) {
        if (hamburgerEl) hamburgerEl.classList.add('open');
        mobileNavEl.classList.add('active');
        document.body.classList.add('overflow-hidden');
      } else {
        if (hamburgerEl) hamburgerEl.classList.remove('open');
        mobileNavEl.classList.remove('active');
        document.body.classList.remove('overflow-hidden');
      }
    }
  };

  // Mobile Link Navigation & Smooth Scroll Handler
  window.handleMobileNavLink = function(e, target) {
    // Close mobile nav
    const mobileNavEl = document.querySelector('.mobile-nav, #mobileNavMenu');
    const allHamburgers = document.querySelectorAll('.hamburger, #navHamburger');
    if (mobileNavEl) {
      mobileNavEl.classList.remove('active');
      document.body.classList.remove('overflow-hidden');
    }
    if (allHamburgers) {
      allHamburgers.forEach(h => h.classList.remove('open'));
    }

    if (target === 'tracker') {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const openTrackerBtn = document.querySelector('.open-tracker-btn:not(.mobile-nav-item)');
      if (openTrackerBtn) {
        openTrackerBtn.click();
      } else {
        const trackerModal = document.querySelector('#trackerModal, .tracker-modal');
        if (trackerModal) trackerModal.classList.add('active');
      }
      return;
    }

    if (target === 'orders') {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      openOrders();
      return;
    }

    if (target && target.startsWith('#')) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const targetEl = document.querySelector(target);
      if (targetEl) {
        setTimeout(() => {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 150);
      } else {
        window.location.hash = target;
      }
      return;
    }

    if (target && !target.startsWith('#')) {
      window.location.href = target;
    }
  };

  // Universal delegated click listener for hamburger and mobile nav
  document.addEventListener('click', (e) => {
    const hamburgerBtn = e.target.closest('.hamburger, #navHamburger');
    if (hamburgerBtn) {
      window.toggleMobileNav(e);
      return;
    }

    const mobileLink = e.target.closest('.mobile-nav a, #mobileNavMenu a, .mobile-nav-close');
    if (mobileLink && !mobileLink.getAttribute('onclick')) {
      const href = mobileLink.getAttribute('href');
      if (href) {
        window.handleMobileNavLink(e, href);
      }
    }
  });

  /* ==========================================================================
     E-Commerce State Synchronization
     ========================================================================== */
  const updateMobileFloatingCart = () => {
    const floatingBar = document.getElementById('mobileFloatingCartBar');
    if (!floatingBar) return;
    const isMobile = window.innerWidth <= 768;
    const hasItems = cart && cart.length > 0;
    const isDrawerOpen = (typeof cartDrawer !== 'undefined' && cartDrawer && cartDrawer.classList.contains('active')) ||
                         (typeof checkoutModalOverlay !== 'undefined' && checkoutModalOverlay && checkoutModalOverlay.classList.contains('active')) ||
                         (document.body.classList.contains('overflow-hidden'));

    if (isMobile && hasItems && !isDrawerOpen) {
      const subtotal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
      const subtotalEl = document.getElementById('floatingCartSubtotal');
      if (subtotalEl) subtotalEl.textContent = `₹${subtotal - calculateCouponDiscount(cart, currentCoupon).discount}`;
      floatingBar.style.display = 'flex';
      document.body.classList.add('has-floating-cart');
      const toastEl = document.getElementById('socialProofToast');
      if (toastEl) {
        toastEl.classList.remove('visible');
        toastEl.style.display = 'none';
      }
    } else {
      floatingBar.style.display = 'none';
      document.body.classList.remove('has-floating-cart');
    }
  };
  window.updateMobileFloatingCart = updateMobileFloatingCart;
  // Some mobile browsers resize only the visual viewport when the keyboard opens.
  // Keep the drawer and its focused field inside that space without moving the page.
  const viewport = window.visualViewport;
  let viewportFrame;
  function fitMobileForm() {
    cancelAnimationFrame(viewportFrame);
    viewportFrame = requestAnimationFrame(() => {
      const field = document.activeElement;
      const pane = field?.closest('#cartDrawer .cart-scroll-body, #checkoutModalOverlay .checkout-body');
      const mobile = window.innerWidth <= 768 || (window.innerWidth <= 1024 && window.innerHeight <= 500);
      const editing = mobile && pane && field.matches('input,textarea') && (!viewport || viewport.scale === 1);
      const root = document.documentElement;
      if (!editing) {
        root.style.removeProperty('--shop-visible-height');
        root.style.removeProperty('--shop-visible-top');
        return;
      }
      root.style.setProperty('--shop-visible-height', (viewport?.height || window.innerHeight) + 'px');
      root.style.setProperty('--shop-visible-top', (viewport?.offsetTop || 0) + 'px');
      const area = pane.getBoundingClientRect();
      const box = field.getBoundingClientRect();
      if (box.top < area.top + 20 || box.bottom > area.bottom - 10) {
        pane.scrollTop += box.top + box.height / 2 - area.top - area.height / 2;
      }
    });
  }
  for (const formOverlay of [cartDrawer, checkoutModalOverlay]) {
    formOverlay?.addEventListener('focusin', fitMobileForm);
    formOverlay?.addEventListener('focusout', fitMobileForm);
  }
  viewport?.addEventListener('resize', fitMobileForm);
  viewport?.addEventListener('scroll', fitMobileForm);
  window.addEventListener('resize', fitMobileForm);
  let lastResizeViewportWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    // Ignore vertical-only resizes caused by mobile browser address bar collapse during scroll
    if (window.innerWidth !== lastResizeViewportWidth) {
      lastResizeViewportWidth = window.innerWidth;
      updateMobileFloatingCart();
    }
  }, { passive: true });

  const updateBadges = () => {
    // Accurately calculate total quantity from state
    const totalQty = (cart || []).reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    const isDesktop = window.innerWidth > 768;
    
    // Update all cart count badges in header, floating bar and drawer title
    document.querySelectorAll('.cart-count').forEach(el => {
      const prev = el.textContent;
      el.textContent = totalQty;
      if (isDesktop && prev !== String(totalQty)) {
        el.classList.remove('cart-badge-bounce');
        void el.offsetWidth;
        el.classList.add('cart-badge-bounce');
      }
    });

    // Update Wishlist counters
    const totalWish = (wishlist || []).length;
    wishlistBadgeCounts.forEach(el => el.textContent = totalWish);

    // Sync active states in product cards
    document.querySelectorAll('.wishlist-btn').forEach(btn => {
      const pId = btn.dataset.productId;
      if (wishlist.includes(pId)) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    updateMobileFloatingCart();
  };

  const saveCart = () => {
    cart = sanitizeCart(cart);
    localStorage.setItem('kamadhenu_cart', JSON.stringify(cart));
    updateBadges();
    renderCart();
    if (checkoutModalOverlay && checkoutModalOverlay.classList.contains('active')) {
      renderCheckoutSummary();
    }
    updateMobileFloatingCart();

    // In real-time: If a 6-digit delivery pincode is entered or remembered, recalculate shipping for new cart weight and subtotal!
    const cleanPin = (document.getElementById('chkPincode')?.value || localStorage.getItem('kamadhenu_user_pincode') || '').replace(/\D/g, '').trim();
    if (cleanPin.length === 6 && typeof calculateShippingRate === 'function') {
      clearTimeout(pincodeCalculationTimer);
      pincodeCalculationTimer = setTimeout(() => calculateShippingRate(cleanPin), 150);
    }
  };

  // Cross-tab real-time cart synchronization
  window.addEventListener('storage', (e) => {
    if (e.key === 'kamadhenu_cart') {
      try {
        cart = sanitizeCart(JSON.parse(e.newValue || '[]'));
        updateBadges();
        renderCart();
        renderCheckoutSummary();
        const pin = (document.getElementById('chkPincode')?.value || localStorage.getItem('kamadhenu_user_pincode') || '').replace(/\D/g, '').trim();
        if (pin.length === 6 && typeof calculateShippingRate === 'function') {
          calculateShippingRate(pin);
        }
      } catch (_) {}
    }
  });

  const saveWishlist = () => {
    localStorage.setItem('kamadhenu_wishlist', JSON.stringify(wishlist));
    updateBadges();
  };

  /* ==========================================================================
     Shopping Cart Operations & Rendering
     ========================================================================== */
  const renderCart = () => {
    if (festiveActive() && (!currentCoupon || !calculateCouponDiscount(cart, currentCoupon).valid)) currentCoupon = festiveCode;
    if (currentCoupon === festiveCode && !festiveActive()) currentCoupon = null;
    document.documentElement.toggleAttribute('data-holiday-cart', festiveActive() && currentCoupon === festiveCode);
    if (!cartItemsContainer) return;
    cartItemsContainer.innerHTML = '';

    if (cart.length === 0) {
      cartItemsContainer.innerHTML = `
        <div class="cart-empty-message">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
          </svg>
          <p>Your luxury cart is empty.</p>
          <button class="btn btn-gold close-cart-drawer-trigger" style="padding: 10px 20px; font-size: 0.85rem;">Continue Shopping</button>
        </div>
      `;
      // Hook the CTA button
      cartItemsContainer.querySelector('.close-cart-drawer-trigger')?.addEventListener('click', closeCart);
      
      // Update totals
      cartSubtotalEl.textContent = '₹0';
      if (cartDiscountRow) cartDiscountRow.style.display = 'none';
      cartTotalEl.textContent = '₹0';
      const cartDeliveryNotice = document.getElementById('cartDeliveryNotice');
      if (cartDeliveryNotice) {
        cartDeliveryNotice.textContent = 'Calculated at checkout';
        cartDeliveryNotice.style.color = 'var(--dark-gold)';
      }
      const cartShippingNote = document.getElementById('cartShippingNote');
      if (cartShippingNote) {
        cartShippingNote.style.display = 'none';
        cartShippingNote.textContent = '';
      }
      const rogueNote = cartTotalEl.parentElement?.querySelector('.cart-shipping-note');
      if (rogueNote) rogueNote.remove();
      checkoutBtn.setAttribute('disabled', 'true');
      const cartUpsellContainer = document.getElementById('cartUpsellContainer');
      if (cartUpsellContainer) {
        cartUpsellContainer.style.display = 'none';
        cartUpsellContainer.innerHTML = '';
      }
      return;
    }

    checkoutBtn.removeAttribute('disabled');

    // Populate items
    let runningSubtotal = 0;
    cart.forEach((item, index) => {
      // Allocate the single rounded order discount across lines, including the last rupee.
      const linePrice = item.price * item.qty;
      const saving = holidaySaving(runningSubtotal + linePrice) - holidaySaving(runningSubtotal);
      runningSubtotal += linePrice;
      const itemRow = document.createElement('div');
      itemRow.className = 'cart-item';
      itemRow.innerHTML = `
        <div class="cart-item-img">
          <img src="${escapeHtml(sanitizeUrl(item.img) || item.img)}" alt="${escapeHtml(item.name)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
          <div class="media-placeholder" style="display:none; padding:5px;">
            <svg style="width:24px; height:24px; margin-bottom:4px;" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3" />
            </svg>
            <span style="font-size:0.6rem;">Kamadhenu</span>
          </div>
        </div>
        <div class="cart-item-details">
          <div>
            <h4 class="cart-item-title">${escapeHtml(item.name)}</h4>
            <p class="cart-item-meta">Size: ${escapeHtml(item.size)}</p>
          </div>
          <div class="cart-item-bottom">
            <span class="cart-item-price">${currentCoupon === festiveCode ? jarPrice(linePrice, saving) : '₹' + linePrice}</span>
            <div class="cart-item-qty">
              <button class="qty-btn dec-qty-cart" data-index="${index}" title="Decrease quantity">-</button>
              <input type="text" class="qty-input" value="${item.qty}" readonly>
              <button class="qty-btn inc-qty-cart" data-index="${index}" title="Increase quantity">+</button>
            </div>
          </div>
        </div>
        <button class="cart-item-remove remove-cart-item" data-index="${index}" title="Remove item">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      `;
      cartItemsContainer.appendChild(itemRow);
    });

    // Subtotal math
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
    cartSubtotalEl.textContent = `₹${subtotal}`;

    // Free Delivery threshold progress bar
    const freeShippingBar = document.getElementById('cartFreeShippingBar');
    const shippingBarText = document.getElementById('shippingBarText');
    const shippingProgressFill = document.getElementById('shippingProgressFill');
    const FREE_SHIPPING_GOAL = 999;

    if (freeShippingBar && shippingBarText && shippingProgressFill) {
      if (subtotal === 0) {
        shippingBarText.innerHTML = `🚚 Cart subtotal of <strong>₹${FREE_SHIPPING_GOAL} or more</strong>: <strong>FREE delivery in Karnataka</strong> or ₹99 outside Karnataka.`;
        shippingProgressFill.style.width = '0%';
        shippingProgressFill.style.backgroundColor = 'var(--primary-gold)';
      } else if (subtotal >= FREE_SHIPPING_GOAL) {
        shippingBarText.innerHTML = `🎉 <strong>Congratulations!</strong> Your cart qualifies for <strong>FREE delivery in Karnataka</strong> or ₹99 outside Karnataka.`;
        shippingProgressFill.style.width = '100%';
        shippingProgressFill.style.backgroundColor = '#27ae60';
      } else {
        const remaining = FREE_SHIPPING_GOAL - subtotal;
        const pct = Math.min(100, Math.round((subtotal / FREE_SHIPPING_GOAL) * 100));
        shippingBarText.innerHTML = `Add <strong>₹${remaining}</strong> more to qualify for <strong>FREE delivery in Karnataka</strong> or ₹99 outside Karnataka.`;
        shippingProgressFill.style.width = `${pct}%`;
        shippingProgressFill.style.backgroundColor = 'var(--primary-gold)';
      }
    }

    // Smart 1-Click Upsell to hit Free Shipping Goal
    const cartUpsellContainer = document.getElementById('cartUpsellContainer');
    if (cartUpsellContainer) {
      if (subtotal > 0 && subtotal < FREE_SHIPPING_GOAL) {
        const remaining = FREE_SHIPPING_GOAL - subtotal;
        const hasP1 = cart.some(i => i.id === 'p1');
        const hasP2 = cart.some(i => i.id === 'p2');

        let recId = 'p1';
        let recSize = '250g';
        let recName = 'Pure Raw Honey';
        let recImg = 'assets/raw_honey.jpg';

        if (hasP1 && !hasP2) {
          recId = 'p2';
          recSize = '250g';
          recName = 'Dry Fruits Honey';
          recImg = 'assets/dry_fruits_honey_details.jpg';
        } else if (remaining <= 250) {
          recId = 'p1';
          recSize = '250g';
          recName = 'Pure Raw Honey';
          recImg = 'assets/raw_honey.jpg';
        } else {
          recId = 'p1';
          recSize = '500g';
          recName = 'Pure Raw Honey';
          recImg = 'assets/raw_honey.jpg';
        }
        const recPrice = (productDatabase[recId]?.prices?.[recSize]) || 250;

        cartUpsellContainer.style.display = 'block';
        cartUpsellContainer.innerHTML = `
          <div class="cart-upsell-card">
            <img src="${recImg}" alt="${recName}" class="cart-upsell-thumb" />
            <div class="cart-upsell-info">
              <div class="cart-upsell-badge">🎯 Unlock Free Delivery</div>
              <div class="cart-upsell-title">${recName} <span class="cart-upsell-size">(${recSize})</span></div>
              <div class="cart-upsell-price">${currentCoupon === festiveCode ? jarPrice(recPrice) : '₹' + recPrice}</div>
            </div>
            <button type="button" class="btn-cart-upsell-add" data-id="${recId}" data-size="${recSize}">
              + Add
            </button>
          </div>
        `;

        const addUpsellBtn = cartUpsellContainer.querySelector('.btn-cart-upsell-add');
        if (addUpsellBtn) {
          addUpsellBtn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            addUpsellBtn.innerHTML = '✓ Added!';
            addUpsellBtn.style.background = '#27ae60';
            addItemToCart(recId, recSize, 1, false);
            if (window.CartCelebration) {
              window.CartCelebration.playChime(false);
            }
          };
        }
      } else {
        cartUpsellContainer.style.display = 'none';
        cartUpsellContainer.innerHTML = '';
      }
    }

    // Coupon Calculations (single shared calculator)
    const couponCalc = calculateCouponDiscount(cart, currentCoupon);
    const discount = couponCalc.discount;
    const cartDiscountLabelEl = document.getElementById('cartDiscountLabel');

    if (couponCalc.valid && discount > 0) {
      if (cartDiscountRow) cartDiscountRow.style.display = 'flex';
      if (cartDiscountEl) cartDiscountEl.textContent = `-₹${discount}`;
      if (cartDiscountLabelEl) {
        const codeData = validCoupons[currentCoupon];
        const tag = codeData.type === 'percent' ? `${codeData.value}% OFF` : `₹${codeData.value} OFF`;
        cartDiscountLabelEl.innerHTML = `Discount (${escapeHtml(currentCoupon)} · ${tag}) <button type="button" id="removeCouponBtn" class="remove-coupon-btn" aria-label="Remove applied coupon">Remove</button>`;
        if (currentCoupon === festiveCode) cartDiscountLabelEl.textContent = 'Holiday savings · ' + tag;
        const removeBtn = document.getElementById('removeCouponBtn');
        if (removeBtn) {
          removeBtn.onclick = () => {
            currentCoupon = null;
            if (couponInput) couponInput.value = '';
            if (couponFeedback) {
              couponFeedback.textContent = '';
              couponFeedback.className = 'coupon-feedback';
            }
            renderCart();
            renderCheckoutSummary();
          };
        }
      }
    } else {
      if (cartDiscountRow) cartDiscountRow.style.display = 'none';
      if (couponCalc.ineligibleOnly && currentCoupon) {
        const ineligibleCode = currentCoupon;
        currentCoupon = null;
        if (couponFeedback) {
          couponFeedback.textContent = `Coupon "${ineligibleCode}" is only valid on Pure Raw Honey and Dry Fruits Honey (not applicable to Bee-Crafted Honey Comb Jar or Honey Cake).`;
          couponFeedback.className = 'coupon-feedback error';
        }
      } else if (couponCalc.belowMinWeight && currentCoupon) {
        const minCode = currentCoupon;
        currentCoupon = null;
        if (couponFeedback) {
          couponFeedback.textContent = `Coupon "${minCode}" requires a minimum purchase of ${couponCalc.minEligibleKg} kg of Pure Raw Honey or Dry Fruits Honey (currently ${couponCalc.eligibleWeightKg} kg).`;
          couponFeedback.className = 'coupon-feedback error';
        }
      } else if (currentCoupon && !validCoupons[currentCoupon]) {
        currentCoupon = null;
      }
    }

    // Cart shows subtotal only — delivery calculated at checkout after pincode entry
    const subtotalAfterDiscount = Math.max(0, subtotal - discount);
    cartTotalEl.textContent = `₹${subtotalAfterDiscount}`;

    // Clean up any rogue element mistakenly injected into the total-row flex container
    const rogueNote = cartTotalEl.parentElement?.querySelector('.cart-shipping-note');
    if (rogueNote) rogueNote.remove();

    // Delivery row & dedicated subtitle note below Total Payable
    const cartDeliveryNotice = document.getElementById('cartDeliveryNotice');
    const cartShippingNote = document.getElementById('cartShippingNote');

    if (subtotal >= FREE_SHIPPING_GOAL) {
      if (cartDeliveryNotice) {
        cartDeliveryNotice.innerHTML = '<span style="color:#27ae60; font-weight:700;">FREE (KA) / ₹99 (Other)</span>';
      }
      if (cartShippingNote) {
        cartShippingNote.style.display = 'block';
        cartShippingNote.innerHTML = '🎉 <strong>Free Delivery in Karnataka</strong> &bull; Flat ₹99 courier outside Karnataka';
      }
    } else {
      if (cartDeliveryNotice) {
        cartDeliveryNotice.textContent = 'Calculated at checkout';
        cartDeliveryNotice.style.color = 'var(--dark-gold)';
      }
      if (cartShippingNote) {
        cartShippingNote.style.display = 'block';
        cartShippingNote.textContent = '*Standard delivery calculated at checkout based on pincode';
      }
    }

    // Wire up events safely with closest() selector
    cartItemsContainer.querySelectorAll('.dec-qty-cart').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const button = e.target.closest('.dec-qty-cart');
        const idx = parseInt(button.dataset.index, 10);
        if (!isNaN(idx) && cart[idx]) {
          measureStore('remove_from_cart', [{ ...cart[idx], qty: 1 }]);
          if (cart[idx].qty > 1) {
            cart[idx].qty--;
          } else {
            cart.splice(idx, 1);
          }
          saveCart();
        }
      };
    });

    cartItemsContainer.querySelectorAll('.inc-qty-cart').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const button = e.target.closest('.inc-qty-cart');
        const idx = parseInt(button.dataset.index, 10);
        if (!isNaN(idx) && cart[idx]) {
          cart[idx].qty++;
          saveCart();
          measureStore('add_to_cart', [{ ...cart[idx], qty: 1 }]);
        }
      };
    });

    cartItemsContainer.querySelectorAll('.remove-cart-item').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const button = e.target.closest('.remove-cart-item');
        const idx = parseInt(button.dataset.index, 10);
        if (!isNaN(idx) && cart[idx]) {
          measureStore('remove_from_cart', [cart[idx]]);
          cart.splice(idx, 1);
          saveCart();
        }
      };
    });
  };

  // Re-sync cart on pageshow to handle browser back button and mobile BFCache
  window.addEventListener('pageshow', () => {
    try {
      const saved = localStorage.getItem('kamadhenu_cart');
      cart = saved ? JSON.parse(saved) : [];
    } catch (e) {
      cart = [];
    }
    renderCart();
    updateBadges();
  });

  // Coupon & Referral Engine
  if (couponInput) {
    couponInput.addEventListener('input', () => {
      const start = couponInput.selectionStart;
      const end = couponInput.selectionEnd;
      couponInput.value = couponInput.value.toUpperCase();
      if (start !== null && end !== null) {
        couponInput.setSelectionRange(start, end);
      }
    });

    couponInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        couponInput.blur();
        applyCouponBtn?.click();
      }
    });
  }

  function revealCouponFeedbackOnMobile() {
    if (couponFeedback && window.innerWidth <= 768) {
      requestAnimationFrame(() => {
        couponFeedback.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  }

  if (applyCouponBtn) {
    applyCouponBtn.addEventListener('click', async () => {
      if (couponInput && document.activeElement === couponInput) {
        couponInput.blur();
      }
      const code = (couponInput.value || '').trim().toUpperCase();
      couponFeedback.className = 'coupon-feedback';
      
      if (!code) {
        couponFeedback.textContent = 'Please enter a coupon or referral code.';
        couponFeedback.classList.add('error');
        revealCouponFeedbackOnMobile();
        return;
      }

      if (currentCoupon === code && validCoupons[code]) {
        const existingCalc = calculateCouponDiscount(cart, code);
        if (existingCalc.valid) {
          couponFeedback.textContent = `Coupon "${code}" is already applied (no duplicate stacking).`;
          couponFeedback.classList.add('success');
          revealCouponFeedbackOnMobile();
          return;
        }
      }

      if (code === festiveCode && !festiveActive()) {
        couponFeedback.textContent = 'The festive offer is no longer available.';
        couponFeedback.classList.add('error');
        revealCouponFeedbackOnMobile();
        return;
      }

      // 1. Instant check for local static coupons (single active coupon, no stacking)
      if (validCoupons[code]) {
        const codeData = validCoupons[code];
        const previewCalc = calculateCouponDiscount(cart, code);

        if (cart.length > 0 && previewCalc.ineligibleOnly) {
          couponFeedback.textContent = `Coupon "${code}" is only valid on Pure Raw Honey and Dry Fruits Honey (not applicable to Bee-Crafted Honey Comb Jar or Honey Cake).`;
          couponFeedback.classList.add('error');
          renderCart();
          renderCheckoutSummary();
          revealCouponFeedbackOnMobile();
          return;
        }

        if (cart.length > 0 && previewCalc.belowMinWeight) {
          couponFeedback.textContent = `Coupon "${code}" requires a minimum purchase of ${previewCalc.minEligibleKg} kg of Pure Raw Honey or Dry Fruits Honey (currently ${previewCalc.eligibleWeightKg} kg).`;
          couponFeedback.classList.add('error');
          renderCart();
          renderCheckoutSummary();
          revealCouponFeedbackOnMobile();
          return;
        }

        currentCoupon = code;
        if (cart.length === 0 && Array.isArray(codeData.eligibleProductIds)) {
          couponFeedback.textContent = `Coupon "${code}" saved! Add Pure Raw Honey or Dry Fruits Honey to get ${codeData.value}% OFF.`;
        } else if (previewCalc.isPartial) {
          couponFeedback.textContent = `Coupon "${code}" applied! ${codeData.value}% OFF (-₹${previewCalc.discount}) applied to Pure Raw Honey & Dry Fruits Honey items only.`;
        } else {
          couponFeedback.textContent = `Coupon "${code}" applied successfully! You got ${codeData.value}${codeData.type === 'percent' ? '% off' : ' Rs off'}.`;
        }
        couponFeedback.classList.add('success');
        if (window.KamadhenuSound) window.KamadhenuSound.play('coupon');
        renderCart();
        renderCheckoutSummary();
        revealCouponFeedbackOnMobile();
        return;
      }

      // 2. Dynamic check for live admin-created referral offers & reward codes
      try {
        applyCouponBtn.disabled = true;
        couponFeedback.textContent = 'Verifying referral code...';
        couponFeedback.className = 'coupon-feedback verifying';

        const subtotal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
        const res = await fetchWithTimeout('/api/referrals/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            subtotal,
            items: cart.map(i => ({ productId: i.id, weightVariant: i.size, quantity: i.qty })),
            customerMobile: document.getElementById('chkPhone')?.value || null
          })
        }, 8000);

        const data = await res.json();
        if (data.success && data.valid) {
          currentCoupon = code;
          validCoupons[code] = {
            type: data.discountType,
            value: data.discountValue
          };
          couponFeedback.textContent = data.message || `Referral code "${code}" applied! You got ${data.discountValue}% off.`;
          couponFeedback.classList.add('success');
          if (window.KamadhenuSound) window.KamadhenuSound.play('coupon');
          renderCart();
          renderCheckoutSummary();
        } else {
          couponFeedback.textContent = data.message || 'Invalid coupon or referral code.';
          couponFeedback.classList.add('error');
        }
      } catch (err) {
        couponFeedback.textContent = 'Unable to verify code right now. Please try again.';
        couponFeedback.classList.add('error');
      } finally {
        applyCouponBtn.disabled = false;
        revealCouponFeedbackOnMobile();
      }
    });
  }

  // Auto-capture & prefill referral codes from URL query param (?ref= or ?coupon=)
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const refCode = urlParams.get('ref') || urlParams.get('referral') || urlParams.get('coupon');
    if (refCode) {
      const cleanRef = refCode.trim().toUpperCase();
      sessionStorage.setItem('khf_referral_code', cleanRef);
      if (couponInput && !couponInput.value) {
        couponInput.value = cleanRef;
        if (cart.length > 0 && applyCouponBtn && !festiveActive()) {
          setTimeout(() => applyCouponBtn.click(), 600);
        }
      }
    }
  } catch (e) {}

  // Optional commerce measurement: the consented React bridge accepts only catalog IDs and quantities.
  const measureStore = (name, items) => {
    try {
      if (typeof window.khfTrackStoreEvent === 'function') window.khfTrackStoreEvent(name, items);
    } catch (_) { /* Analytics never interrupts shopping. */ }
  };

  // Add Item to local cart helper
  const addItemToCart = (productId, size, qty = 1, openDrawer = false) => {
    const dbProduct = productDatabase[productId];
    if (!dbProduct) return;

    if (dbProduct.stockStatus === 'OUT_OF_STOCK') {
      alert(`Sorry, "${dbProduct.name}" is currently out of stock.`);
      return;
    }

    const unitPrice = dbProduct.prices[size];
    if (!Number.isFinite(unitPrice) || !Number.isSafeInteger(qty) || qty < 1) return;
    
    // Check if this specific item + size is already in cart
    const existingIndex = cart.findIndex(item => item.id === productId && item.size === size);

    if (existingIndex > -1) {
      cart[existingIndex].qty += qty;
    } else {
      cart.push({
        id: productId,
        name: dbProduct.name,
        size: size,
        price: unitPrice,
        qty: qty,
        img: dbProduct.image
      });
    }

    saveCart();
    measureStore('add_to_cart', [{ id: productId, size, qty }]);
    
    if (openDrawer) {
      openCart();
    }
    return true;
  };

  /* ==========================================================================
     Cart Drawer Overlay UI Controls
     ========================================================================== */
  function openCart(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (cart.length) prepareCashfree();
    if (cart.length && cartDrawer && !cartDrawer.classList.contains('active')) measureStore('view_cart', cart);
    if (cartOverlay) cartOverlay.classList.add('active');
    if (cartDrawer) cartDrawer.classList.add('active');
    document.body.classList.add('overflow-hidden');
    document.documentElement.classList.add('overflow-hidden');
    updateMobileFloatingCart();
    requestAnimationFrame(() => {
      const pane = cartDrawer?.querySelector('.cart-scroll-body');
      if (pane) pane.scrollTop = 0;
    });
  }

  function closeCart(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (cartOverlay) cartOverlay.classList.remove('active');
    if (cartDrawer) cartDrawer.classList.remove('active');
    const isCheckoutOpen = typeof checkoutModalOverlay !== 'undefined' && checkoutModalOverlay && checkoutModalOverlay.classList.contains('active');
    const isNavOpen = typeof mobileNav !== 'undefined' && mobileNav && mobileNav.classList.contains('active');
    if (!isCheckoutOpen && !isNavOpen) {
      document.body.classList.remove('overflow-hidden');
      document.documentElement.classList.remove('overflow-hidden');
    }
    updateMobileFloatingCart();
  }

  // Expose globally for inline buttons and mobile handlers
  window.openCart = openCart;
  window.closeCart = closeCart;

  openCartBtns.forEach(btn => {
    btn.addEventListener('click', openCart);
  });
  if (closeCartBtn) closeCartBtn.addEventListener('click', closeCart);
  if (cartOverlay) cartOverlay.addEventListener('click', closeCart);

  /* ==========================================================================
     Customer Memory & Order History Architecture
     ========================================================================== */
  const openOrdersBtns = document.querySelectorAll('.open-orders-btn');
  const ordersOverlay = document.getElementById('ordersOverlay');
  const ordersDrawer = document.getElementById('ordersDrawer');
  const closeOrdersBtn = document.getElementById('closeOrdersBtn');
  const customerOrdersContainer = document.getElementById('customerOrdersContainer');
  const customerWelcomeSub = document.getElementById('customerWelcomeSub');
  const customerLogoutBtn = document.getElementById('customerLogoutBtn');
  const openOrdersNavBtn = document.getElementById('openOrdersBtn');
  const mobileOrdersLink = document.getElementById('mobileOrdersLink');
  const mobileOrdersLabel = document.getElementById('mobileOrdersLabel');
  const savedAddressesSection = document.getElementById('savedAddressesSection');
  const savedAddressesList = document.getElementById('savedAddressesList');
  const btnNewAddress = document.getElementById('btnNewAddress');
  let currentCustomer = null;

  function openOrders() {
    closeCart();
    if (ordersOverlay) ordersOverlay.classList.add('active');
    if (ordersDrawer) ordersDrawer.classList.add('active');
    document.body.classList.add('overflow-hidden');
    document.documentElement.classList.add('overflow-hidden');
    const ordersContainer = document.getElementById('customerOrdersContainer');
    if (ordersContainer) ordersContainer.scrollTop = 0;
    if (ordersDrawer) ordersDrawer.scrollTop = 0;
    loadCustomerOrders();
  }

  function closeOrders() {
    if (ordersOverlay) ordersOverlay.classList.remove('active');
    if (ordersDrawer) ordersDrawer.classList.remove('active');
    const isCheckoutOpen = typeof checkoutModalOverlay !== 'undefined' && checkoutModalOverlay && checkoutModalOverlay.classList.contains('active');
    const isCartOpen = typeof cartDrawer !== 'undefined' && cartDrawer && cartDrawer.classList.contains('active');
    const isNavOpen = typeof mobileNav !== 'undefined' && mobileNav && mobileNav.classList.contains('active');
    if (!isCheckoutOpen && !isCartOpen && !isNavOpen) {
      document.body.classList.remove('overflow-hidden');
      document.documentElement.classList.remove('overflow-hidden');
    }
  }

  // Expose globally for inline header and bottom bar buttons
  window.openOrders = openOrders;
  window.closeOrders = closeOrders;

  if (closeOrdersBtn) closeOrdersBtn.addEventListener('click', closeOrders);
  if (ordersOverlay) ordersOverlay.addEventListener('click', closeOrders);
  openOrdersBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      openOrders();
    });
  });

  if (customerLogoutBtn) {
    customerLogoutBtn.addEventListener('click', async () => {
      try {
        await fetch('/api/customer/logout', { method: 'POST' });
      } catch (e) {}
      currentCustomer = null;
      try {
        localStorage.removeItem('kamadhenu_customer_mobile');
        localStorage.removeItem('kamadhenu_last_order');
      } catch (e) {}
      const customerBadgeDot = document.getElementById('customerBadgeDot');
      const mobileCustomerBadgeDot = document.getElementById('mobileCustomerBadgeDot');
      if (customerBadgeDot) customerBadgeDot.style.display = 'none';
      if (mobileCustomerBadgeDot) mobileCustomerBadgeDot.style.display = 'none';
      if (savedAddressesSection) savedAddressesSection.style.display = 'none';
      if (customerWelcomeSub) customerWelcomeSub.textContent = 'Welcome back!';
      closeOrders();
      showToast('Switched customer account');
    });
  }

  async function checkCustomerSession() {
    try {
      const res = await fetch('/api/customer/me', { credentials: 'same-origin' });
      const data = await res.json();
      const customerBadgeDot = document.getElementById('customerBadgeDot');
      const mobileCustomerBadgeDot = document.getElementById('mobileCustomerBadgeDot');

      if (openOrdersNavBtn) {
        openOrdersNavBtn.style.display = 'inline-flex';
      }
      if (mobileOrdersLink) {
        mobileOrdersLink.style.display = 'flex';
      }

      if (data && data.authenticated && data.customer) {
        currentCustomer = data;
        const firstName = data.customer.name.trim().split(' ')[0] || 'Customer';

        if (openOrdersNavBtn) {
          openOrdersNavBtn.title = `My Orders (${firstName})`;
        }
        if (customerBadgeDot) customerBadgeDot.style.display = 'block';
        if (mobileCustomerBadgeDot) mobileCustomerBadgeDot.style.display = 'block';

        if (mobileOrdersLabel) {
          mobileOrdersLabel.textContent = `My Orders (${data.ordersCount || 0})`;
        }
        if (customerWelcomeSub) {
          customerWelcomeSub.textContent = `Welcome back, ${firstName}! • ${data.customer.mobile}`;
        }

        // Pre-fill checkout contact info if empty
        const chkName = document.getElementById('chkName');
        const chkPhone = document.getElementById('chkPhone');
        const chkEmail = document.getElementById('chkEmail');
        if (chkName && !chkName.value) chkName.value = data.customer.name;
        if (chkPhone && !chkPhone.value) chkPhone.value = data.customer.mobile;
        if (chkEmail && !chkEmail.value) chkEmail.value = data.customer.email;

        // Render saved addresses if available
        if (data.savedAddresses && data.savedAddresses.length > 0) {
          renderSavedAddresses(data.savedAddresses);
        }
      } else {
        if (customerBadgeDot) customerBadgeDot.style.display = 'none';
        if (mobileCustomerBadgeDot) mobileCustomerBadgeDot.style.display = 'none';
        if (savedMobile) {
          if (customerWelcomeSub) customerWelcomeSub.textContent = `Saved Mobile: ${savedMobile}`;
        }
      }
    } catch (err) {
      console.debug('No returning customer session:', err);
    }
  }

  function renderSavedAddresses(addresses) {
    if (!savedAddressesSection || !savedAddressesList) return;
    savedAddressesList.innerHTML = '';

    const existingToggle = savedAddressesSection.querySelector('.btn-toggle-saved-addrs');
    if (existingToggle) existingToggle.remove();
    savedAddressesList.classList.remove('show-all');

    if (!addresses || addresses.length === 0) {
      savedAddressesSection.style.display = 'none';
      return;
    }

    savedAddressesSection.style.display = 'block';

    addresses.forEach((addr, idx) => {
      const isExtra = idx >= 2;
      const card = document.createElement('div');
      card.className = `saved-addr-card ${idx === 0 ? 'selected' : ''} ${isExtra ? 'saved-addr-extra' : ''}`;
      card.innerHTML = `
        <input type="radio" name="selectedSavedAddress" class="saved-addr-radio" id="savedAddr_${escapeHtml(addr.id)}" ${idx === 0 ? 'checked' : ''}>
        <div class="saved-addr-details">
          <div class="saved-addr-recipient">
            <span>${escapeHtml(addr.recipientName || currentCustomer?.customer?.name)} (${escapeHtml(addr.mobileNumber || currentCustomer?.customer?.mobile)})</span>
            <span style="font-family:monospace; color:#8c7851;">${escapeHtml(addr.pincode)}</span>
          </div>
          <div>${escapeHtml(addr.addressLine1)}${addr.addressLine2 ? ', ' + escapeHtml(addr.addressLine2) : ''}${addr.area ? ', ' + escapeHtml(addr.area) : ''}</div>
          <div style="color:#718096; font-size:0.75rem;">${escapeHtml(addr.city)}, ${escapeHtml(addr.state)}${addr.landmark ? ' • ' + escapeHtml(addr.landmark) : ''}</div>
        </div>
      `;

      card.addEventListener('click', () => {
        document.querySelectorAll('.saved-addr-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        const radio = card.querySelector('.saved-addr-radio');
        if (radio) radio.checked = true;

        // Populate form inputs
        const chkName = document.getElementById('chkName');
        const chkPhone = document.getElementById('chkPhone');
        const chkAddress = document.getElementById('chkAddress');
        const chkArea = document.getElementById('chkArea');
        const chkCity = document.getElementById('chkCity');
        const chkState = document.getElementById('chkState');
        const chkPincode = document.getElementById('chkPincode');
        const chkLandmark = document.getElementById('chkLandmark');

        if (chkName && addr.recipientName) chkName.value = addr.recipientName;
        if (chkPhone && addr.mobileNumber) chkPhone.value = addr.mobileNumber;
        if (chkAddress) chkAddress.value = addr.addressLine1;
        if (chkArea) chkArea.value = addr.area || '';
        if (chkCity) chkCity.value = addr.city || 'Bengaluru';
        if (chkState) chkState.value = addr.state || 'Karnataka';
        if (chkPincode) chkPincode.value = addr.pincode;
        if (chkLandmark) chkLandmark.value = addr.landmark || '';

        // Trigger shipping calculation and Bangalore COD check
        if (chkPincode && chkPincode.value.trim().length === 6) {
          calculateShippingRate(chkPincode.value.trim());
          if (typeof updatePincodeDeliveryBadge === 'function') {
            updatePincodeDeliveryBadge(chkPincode.value.trim());
          }
        }
        if (typeof updateCodBangaloreAvailability === 'function') {
          updateCodBangaloreAvailability(addr.pincode);
        }
      });

      savedAddressesList.appendChild(card);
    });

    // Only show 2 addresses by default if customer has more than 2 addresses
    if (addresses.length > 2) {
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'btn-toggle-saved-addrs';
      const remainingCount = addresses.length - 2;
      toggleBtn.innerHTML = `<span>▾ View ${remainingCount} more saved address${remainingCount > 1 ? 'es' : ''}</span>`;
      toggleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const isShowAll = savedAddressesList.classList.toggle('show-all');
        toggleBtn.innerHTML = isShowAll
          ? `<span>▴ Show less (showing 2 of ${addresses.length})</span>`
          : `<span>▾ View ${remainingCount} more saved address${remainingCount > 1 ? 'es' : ''}</span>`;
      });
      savedAddressesSection.appendChild(toggleBtn);
    }

    // Auto-populate first address if address input is currently blank
    const firstAddr = addresses[0];
    const chkAddress = document.getElementById('chkAddress');
    if (firstAddr && chkAddress && !chkAddress.value) {
      const chkName = document.getElementById('chkName');
      const chkPhone = document.getElementById('chkPhone');
      const chkArea = document.getElementById('chkArea');
      const chkCity = document.getElementById('chkCity');
      const chkState = document.getElementById('chkState');
      const chkPincode = document.getElementById('chkPincode');
      const chkLandmark = document.getElementById('chkLandmark');

      if (chkName && firstAddr.recipientName) chkName.value = firstAddr.recipientName;
      if (chkPhone && firstAddr.mobileNumber) chkPhone.value = firstAddr.mobileNumber;
      chkAddress.value = firstAddr.addressLine1;
      if (chkArea) chkArea.value = firstAddr.area || '';
      if (chkCity) chkCity.value = firstAddr.city || 'Bengaluru';
      if (chkState) chkState.value = firstAddr.state || 'Karnataka';
      if (chkPincode) chkPincode.value = firstAddr.pincode;
      if (chkLandmark) chkLandmark.value = firstAddr.landmark || '';

      if (chkPincode && chkPincode.value.trim().length === 6) {
        calculateShippingRate(chkPincode.value.trim());
      }
      if (typeof updateCodBangaloreAvailability === 'function') {
        updateCodBangaloreAvailability(firstAddr.pincode);
      }
    }
  }

  if (btnNewAddress) {
    btnNewAddress.addEventListener('click', () => {
      document.querySelectorAll('.saved-addr-card').forEach(c => c.classList.remove('selected'));
      document.querySelectorAll('.saved-addr-radio').forEach(r => r.checked = false);
      const chkAddress = document.getElementById('chkAddress');
      const chkArea = document.getElementById('chkArea');
      const chkPincode = document.getElementById('chkPincode');
      const chkLandmark = document.getElementById('chkLandmark');
      if (chkAddress) chkAddress.value = '';
      if (chkArea) chkArea.value = '';
      if (chkPincode) chkPincode.value = '';
      if (chkLandmark) chkLandmark.value = '';
      if (chkAddress) chkAddress.focus();
    });
  }

  async function loadCustomerOrders(overrideOrderNum) {
    if (!customerOrdersContainer) return;
    customerOrdersContainer.innerHTML = `
      <div style="text-align:center; padding: 40px 20px; color:#8c7851;">
        <p style="font-weight:600; font-size:0.9rem;">Fetching your order history...</p>
      </div>
    `;

    try {
      // Fetch authenticated customer orders using session cookie
      const res = await fetch('/api/customer/orders', { credentials: 'same-origin' });
      const data = await res.json();

      if (!data.success || !data.orders || data.orders.length === 0) {
        const savedOrder = (typeof overrideOrderNum === 'string' && overrideOrderNum.trim())
          ? overrideOrderNum.trim()
          : (localStorage.getItem('kamadhenu_last_order') || '');

        customerOrdersContainer.innerHTML = `
          <div style="text-align:center; padding: 40px 20px; color:#718096;">
            <div style="font-size: 2.8rem; margin-bottom: 12px;">🍯</div>
            <h4 style="font-size: 1.1rem; color: #2d3748; margin-bottom: 6px;">Track Your Order</h4>
            <p style="font-size: 0.85rem; max-width: 320px; margin: 0 auto 16px; color:#718096;">
              Enter your Order Number to view live courier tracking & shipment details.
            </p>
            <div style="display:flex; gap:8px; max-width:320px; margin:0 auto 16px;">
              <input type="text" id="inputOrdersPhone" class="form-control" placeholder="Order Number (e.g. KHF-ORD-...)" style="padding:9px 12px; font-size:0.85rem;" value="${savedOrder || ''}">
              <button class="btn btn-gold" id="btnLookupOrders" style="padding:9px 16px; font-size:0.85rem; white-space:nowrap;">Track</button>
            </div>
            <button class="btn btn-charcoal" id="btnShopFromOrders" style="padding: 9px 22px; font-size:0.85rem;">Explore Honey Collection</button>
          </div>
        `;
        const btnLookup = document.getElementById('btnLookupOrders');
        const inputPhone = document.getElementById('inputOrdersPhone');
        const handleSearch = () => {
          const raw = (inputPhone?.value || '').trim();
          if (raw.length >= 3) {
            closeOrders();
            if (typeof openTracker === 'function') {
              openTracker(raw.toUpperCase());
            }
          } else {
            alert('Please enter your Order Number (e.g. KHF-ORD-...) to track.');
          }
        };

        if (btnLookup && inputPhone) {
          btnLookup.addEventListener('click', handleSearch);
          inputPhone.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSearch();
            }
          });
        }

        const btnShop = document.getElementById('btnShopFromOrders');
        if (btnShop) {
          btnShop.addEventListener('click', () => {
            closeOrders();
            const prodSection = document.getElementById('products');
            if (prodSection) prodSection.scrollIntoView({ behavior: 'smooth' });
          });
        }
        return;
      }

      customerOrdersContainer.innerHTML = '';

      data.orders.forEach(order => {
        const card = document.createElement('div');
        card.className = 'customer-order-card';

        const dateStr = new Date(order.createdAt).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        });

        let statusClass = 'status-new';
        if (order.orderStatus === 'CONFIRMED') statusClass = 'status-confirmed';
        else if (order.orderStatus === 'SHIPPED') statusClass = 'status-shipped';
        else if (order.orderStatus === 'DELIVERED') statusClass = 'status-delivered';
        else if (order.orderStatus === 'CANCELLED') statusClass = 'status-cancelled';

        // Products HTML
        const productsHtml = (order.items || []).map(it => `
          <div class="order-product-row">
            <div>
              <span class="order-product-name">${escapeHtml(it.productNameSnapshot || 'Honey')}</span>
              <span class="order-product-meta">(${escapeHtml(it.weightVariant)}) × ${Number(it.quantity) || 1}</span>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="font-weight:700; color:#2d3748;">₹${Number(it.totalPrice) || 0}</span>
              <button class="btn-buy-again btn-item-reorder" 
                data-product-id="${escapeHtml(it.productId)}" 
                data-size="${escapeHtml(it.weightVariant)}" 
                data-qty="${Number(it.quantity) || 1}" 
                title="Reorder ${escapeHtml(it.productNameSnapshot)}">
                Buy Again
              </button>
            </div>
          </div>
        `).join('');

        // Address HTML
        const addr = order.shippingAddress;
        const addrStr = addr ? `${escapeHtml(addr.addressLine1)}, ${escapeHtml(addr.city)} (${escapeHtml(addr.pincode)})` : 'Delivery address recorded';

        // Tracking HTML
        let trackingHtml = '';
        if (order.shipment && order.shipment.trackingNumber) {
          const safeTrackUrl = sanitizeUrl(order.shipment.trackingUrl);
          trackingHtml = `
            <div style="margin-top: 8px; padding: 8px 12px; background: #ebf8ff; border-radius: 8px; font-size: 0.78rem; color: #2b6cb0; display:flex; justify-content:space-between; align-items:center;">
              <span>Courier: <b>${escapeHtml(order.shipment.courierProvider)}</b> (${escapeHtml(order.shipment.trackingNumber)})</span>
              ${safeTrackUrl ? `<a href="${escapeHtml(safeTrackUrl)}" target="_blank" rel="noopener noreferrer" style="color:#2b6cb0; font-weight:700; text-decoration:underline;">Track Courier ↗</a>` : ''}
            </div>
          `;
        }

        card.innerHTML = `
          <div class="order-card-header">
            <div>
              <span class="order-number-pill">${escapeHtml(order.orderNumber)}</span>
              <span style="font-size:0.75rem; color:#a0aec0; margin-left:8px;">${escapeHtml(dateStr)}</span>
            </div>
            <span class="order-status-badge ${escapeHtml(statusClass)}">${escapeHtml(order.orderStatus)}</span>
          </div>

          <div class="order-card-products">
            ${productsHtml}
          </div>

          <div style="font-size:0.75rem; color:#718096; background:#f7fafc; padding:8px 12px; border-radius:8px;">
            📍 <b>Delivered to:</b> ${addrStr}
          </div>

          ${trackingHtml}

          <div class="order-card-actions" style="display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; padding-top:10px; border-top:1px solid #edf2f7;">
            <button class="btn-order-track" data-order-number="${escapeHtml(order.orderNumber)}" style="flex:1; min-width:130px; padding:7px 12px; background:#ebf8ff; color:#2b6cb0; border:1px solid #bee3f8; border-radius:6px; font-size:0.78rem; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:5px;">
              🔍 Track Live Status
            </button>
            <a href="/order-confirmation?orderNumber=${encodeURIComponent(order.orderNumber)}" target="_blank" rel="noopener noreferrer" class="btn-order-invoice" style="flex:1; min-width:130px; padding:7px 12px; background:#f7fafc; color:#4a5568; border:1px solid #e2e8f0; border-radius:6px; font-size:0.78rem; font-weight:700; text-decoration:none; display:inline-flex; align-items:center; justify-content:center; gap:5px;">
              📄 Official Invoice ↗
            </a>
          </div>

          <div class="order-card-footer">
            <span style="font-size:0.8rem; color:#718096;">
              Payment: <b style="color:#2d3748;">${escapeHtml(order.paymentMethod)}</b> (${escapeHtml(order.paymentStatus)})
            </span>
            <div style="display:flex; align-items:center; gap:10px;">
              <span class="order-total-amount">₹${Number(order.total) || 0}</span>
              <button class="btn-reorder-all btn-order-reorder-all" title="Reorder all products from this order">
                🔁 Reorder All
              </button>
            </div>
          </div>
        `;

        // Wire Track button
        const trackBtn = card.querySelector('.btn-order-track');
        if (trackBtn) {
          trackBtn.addEventListener('click', () => {
            if (typeof openTracker === 'function') {
              openTracker(order.orderNumber);
            }
          });
        }

        // Wire Reorder All button
        const reorderAllBtn = card.querySelector('.btn-order-reorder-all');
        if (reorderAllBtn) {
          reorderAllBtn.addEventListener('click', () => {
            if (order.items && order.items.length > 0) {
              order.items.forEach(it => {
                addItemToCart(it.productId, it.weightVariant, it.quantity, false);
              });
              renderCart();
              updateBadges();
              closeOrders();
              openCart();
              showToast(`Added ${order.items.length} product(s) to cart for instant reorder!`);
            }
          });
        }

        // Wire Individual Item Reorder buttons
        card.querySelectorAll('.btn-item-reorder').forEach(b => {
          b.addEventListener('click', () => {
            const pId = b.getAttribute('data-product-id');
            const pSize = b.getAttribute('data-size');
            const pQty = parseInt(b.getAttribute('data-qty') || '1', 10);
            
            // Add with current live prices
            addItemToCart(pId, pSize, pQty, true);
            closeOrders();
            showToast(`Added ${pSize} to cart at current live price!`);
          });
        });

        customerOrdersContainer.appendChild(card);
      });

      // Google Reviews Banner in My Orders
      const googleReviewOrderBanner = document.createElement('div');
      googleReviewOrderBanner.style.cssText = 'margin-top:16px; padding:16px; background:#fffdf8; border:1px dashed rgba(216,166,79,0.5); border-radius:12px; text-align:center;';
      googleReviewOrderBanner.innerHTML = `
        <div style="font-size:0.88rem; font-weight:700; color:#3A2A18; margin-bottom:4px;">⭐ How Was Your Kamadhenu Honey?</div>
        <p style="font-size:0.8rem; color:#666; margin:0 0 10px;">Share your honest experience on Google Maps once you have tried your honey.</p>
        <a href="https://g.page/r/CXhHm9VpMOH6EBM/review" target="_blank" rel="noopener noreferrer" class="btn btn-gold" style="display:inline-flex; align-items:center; gap:6px; padding:8px 20px; font-size:0.82rem; font-weight:700; border-radius:20px; text-decoration:none;">
          Leave a Review on Google Maps ↗
        </a>
      `;
      customerOrdersContainer.appendChild(googleReviewOrderBanner);
    } catch (err) {
      customerOrdersContainer.innerHTML = `
        <div style="text-align:center; padding: 40px 20px; color:#e53e3e;">
          <p style="font-weight:600; font-size:0.9rem;">Unable to load orders right now.</p>
          <button class="btn btn-charcoal" id="btnRetryOrders" style="margin-top:12px; padding:6px 16px;">Try Again</button>
        </div>
      `;
      const retryBtn = document.getElementById('btnRetryOrders');
      if (retryBtn) retryBtn.addEventListener('click', loadCustomerOrders);
    }
  }

  /* ==========================================================================
     Real-Time Product Stock & Availability Synchronization
     ========================================================================== */
  const updateHoneycombStockDisplay = () => {
    ['p3', 'p4'].forEach(id => {
      const p = productDatabase[id];
      if (!p) return;
      const card = document.querySelector(`.upcoming-card[data-product-id="${id}"]`);
      if (!card) return;

      const stockPill = card.querySelector('.stock-pill');
      const addBtn = card.querySelector('.upcoming-add-cart-btn');
      const buyBtn = card.querySelector('.upcoming-buy-now-btn');

      if (stockPill) {
        if (p.stockStatus === 'OUT_OF_STOCK') {
          stockPill.innerHTML = `
            <span class="stock-dot" style="width:8px; height:8px; border-radius:50%; background:#e53e3e; box-shadow:0 0 8px #e53e3e; display:inline-block;"></span>
            <span class="stock-text" style="color:#e53e3e !important; font-size:0.78rem; font-weight:700; text-transform:uppercase;">Sold Out</span>
          `;
          stockPill.style.background = 'rgba(229, 62, 62, 0.15)';
          stockPill.style.borderColor = 'rgba(229, 62, 62, 0.4)';
        } else if (p.stockStatus === 'RESTOCKING_SOON') {
          stockPill.innerHTML = `
            <span class="stock-dot" style="width:8px; height:8px; border-radius:50%; background:#dd6b20; box-shadow:0 0 8px #dd6b20; display:inline-block;"></span>
            <span class="stock-text" style="color:#dd6b20 !important; font-size:0.78rem; font-weight:700; text-transform:uppercase;">Restocking in ${Number(p.restockDays) || 3} Days</span>
          `;
          stockPill.style.background = 'rgba(221, 107, 32, 0.15)';
          stockPill.style.borderColor = 'rgba(221, 107, 32, 0.4)';
        } else {
          stockPill.innerHTML = `
            <span class="stock-dot" style="width:8px; height:8px; border-radius:50%; background:#2ecc71; box-shadow:0 0 8px #2ecc71; display:inline-block;"></span>
            <span class="stock-text" style="color:#2ecc71 !important; font-size:0.78rem; font-weight:700; text-transform:uppercase;">Fresh Apiary Stock</span>
          `;
          stockPill.style.background = 'rgba(39, 174, 96, 0.18)';
          stockPill.style.borderColor = 'rgba(46, 204, 113, 0.45)';
        }
      }

      if (p.stockStatus === 'OUT_OF_STOCK') {
        if (addBtn) { addBtn.disabled = true; addBtn.classList.add('btn-disabled'); addBtn.innerHTML = '<span>Sold Out</span>'; }
        if (buyBtn) { buyBtn.disabled = true; buyBtn.classList.add('btn-disabled'); buyBtn.innerHTML = '<span>Out of Stock</span>'; }
      } else if (p.stockStatus === 'RESTOCKING_SOON' && !p.canPreorder) {
        if (addBtn) { addBtn.disabled = true; addBtn.classList.add('btn-disabled'); addBtn.innerHTML = `<span>Restocking Soon</span>`; }
        if (buyBtn) { buyBtn.disabled = true; buyBtn.classList.add('btn-disabled'); buyBtn.innerHTML = `<span>Restocking in ${Number(p.restockDays) || 3}d</span>`; }
      } else {
        if (addBtn) { addBtn.disabled = false; addBtn.classList.remove('btn-disabled'); addBtn.innerHTML = '<span>Add to Cart</span>'; }
        if (buyBtn) { buyBtn.disabled = false; buyBtn.classList.remove('btn-disabled'); buyBtn.innerHTML = '<span>Buy Now</span>'; }
      }
    });
  };

  const updateCardStockBadgeInPlace = (productId) => {
    const p = productDatabase[productId];
    if (!p) return;
    const card = document.getElementById(`product-${productId}`);
    if (!card) return;
    const badge = card.querySelector('.product-badge');
    if (badge) {
      if (p.stockStatus === 'OUT_OF_STOCK') {
        badge.className = 'product-badge out-of-stock';
        badge.textContent = 'Sold Out';
      } else if (p.stockStatus === 'RESTOCKING_SOON') {
        badge.className = 'product-badge restocking';
        badge.textContent = `⏳ ${p.badgeText || `Restocking in ${p.restockDays || 3} days`}`;
      } else {
        badge.className = 'product-badge';
        badge.textContent = p.badgeText || (p.category === 'raw' ? 'Farm Harvest' : p.category === 'honeycomb' ? 'Honeycomb' : 'Deluxe');
      }
    }
  };

  let lastStockSyncTime = 0;
  let stockSyncPromise = null;
  const syncRealtimeStock = async (force = false) => {
    if (isCheckoutSubmitting && !force) return false;
    if (stockSyncPromise) return stockSyncPromise;
    if (!force && Date.now() - lastStockSyncTime < 12000) return true;
    stockSyncPromise = (async () => {
      try {
        const initial = window.khfInitialStock;
        delete window.khfInitialStock;
        const early = !force && initial && performance.now() - initial.started < 8000
          ? await initial.response : null;
        const res = early?.ok ? early : await fetchWithTimeout('/api/products/inventory', { cache: 'no-store' }, 8000);
        const data = await res.json();
        if (!res.ok || !data.success || !data.inventory || isCheckoutSubmitting) return false;
        let cartPriceChanged = false;
        for (const [id, product] of Object.entries(productDatabase)) {
          const remote = data.inventory[id];
          if (!remote) continue;
          const sizes = Object.keys(product.prices);
          if (sizes.every(size => Number.isSafeInteger(remote.prices?.[size]) && remote.prices[size] > 0 && remote.prices[size] <= 100000)) {
            for (const size of sizes) {
              if (product.prices[size] !== remote.prices[size] && cart.some(item => item.id === id && item.size === size)) cartPriceChanged = true;
              product.prices[size] = remote.prices[size];
            }
            const card = document.getElementById('product-' + id);
            const selected = card?.querySelector('.weight-pill.active')?.dataset.size;
            const priceText = card?.querySelector('.card-price-text');
            if (priceText && selected && product.prices[selected]) priceText.innerHTML = jarPrice(product.prices[selected]);
          }
          for (const field of ['stockStatus','restockDays','restockNote','badgeText','canPreorder']) product[field] = remote[field];
          updateCardStockBadgeInPlace(id);
        }
        document.querySelectorAll('.upcoming-price-display, [data-live-price]').forEach(el => {
          const prices = productDatabase[el.dataset.livePrice || el.dataset.productId]?.prices;
          if (!prices) return;
          const amount = el.dataset.priceMode === 'from' ? Math.min(...Object.values(prices)) : prices[el.dataset.priceSize || '500g'];
          if (Number.isSafeInteger(amount)) el.textContent = (el.dataset.priceMode === 'from' ? 'From ₹' : '₹') + amount.toLocaleString('en-IN');
        });
        updateHoneycombStockDisplay();
        if (cartPriceChanged || cart.some(item => item.price !== productDatabase[item.id]?.prices[item.size])) {
          shippingRequestVersion++;
          shippingRequestKey = '';
          shippingRequestPending = false;
          currentShippingDetails = null;
          isShippingCalculated = false;
          saveCart();
          if (checkoutModalOverlay?.classList.contains('active')) {
            showCheckoutError('Some product prices changed. Please review your updated total before paying.');
          } else if (cartDrawer?.classList.contains('active')) {
            showToast('Cart prices updated', 'Please review the current prices.');
          }
        }
        lastStockSyncTime = Date.now();
        return true;
      } catch (err) {
        console.warn('Realtime catalogue sync unavailable:', err);
        return false;
      } finally { stockSyncPromise = null; }
    })();
    return stockSyncPromise;
  };

  const reviewUpdatedPrices = async () => {
    isCheckoutSubmitting = false;
    const refreshed = await syncRealtimeStock(true);
    renderCheckoutSummary();
    showCheckoutError(refreshed ? 'Product prices changed. Review your updated total and click Pay Securely again.' : 'Could not refresh the latest prices. Refresh this page before paying.');
  };

  /* ==========================================================================
     Product Display Generation & Search-Filters
     ========================================================================== */
  const getOptimizedProductMedia = (imgPath, isThumb = false) => {
    if (!imgPath || typeof imgPath !== 'string') return imgPath;
    if (!/^assets\/[^/]+\.(png|jpe?g)$/i.test(imgPath)) return imgPath;
    const fileName = imgPath.slice('assets/'.length);
    const stem = fileName.replace(/\.[^.]+$/, '');
    const slug = stem.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase();
    return isThumb ? `assets/opt/thumb/${slug}.webp` : `assets/opt/${slug}.webp`;
  };

  const renderProductCards = () => {
    if (!productGrid) return;
    productGrid.innerHTML = '';

    const searchQuery = productSearch ? productSearch.value.toLowerCase() : '';
    const activeTab = document.querySelector('.filter-tab.active');
    const activeCategory = activeTab ? activeTab.dataset.filter : 'all';
    const isDesktopViewport = window.innerWidth > 768;
    const gridFragment = document.createDocumentFragment();

    // Loop through our product configs (all 4 products: Raw, Infused, Honeycomb Jar & Honeycomb Box)
    Object.values(productDatabase).forEach(product => {
      // Filter out search matches
      const matchesSearch = product.name.toLowerCase().includes(searchQuery) || product.baseDesc.toLowerCase().includes(searchQuery);
      // Filter out category tabs
      const matchesCategory = activeCategory === 'all' || product.category === activeCategory;

      if (!matchesSearch || !matchesCategory) return;

      const productCard = document.createElement('div');
      productCard.className = isDesktopViewport ? 'product-card reveal reveal-fade-up' : 'product-card';
      productCard.id = `product-${product.id}`;
      productCard.dataset.productId = product.id;

      // Select ₹449 variant as default active size if available (Pure Honey 500g, Dry Fruits 250g)
      const defaultSize = (product.id === 'p1' ? '500g' : product.id === 'p2' ? '250g' : '500g');
      const sizePrice = product.prices[defaultSize];

      const hasGallery = product.images && product.images.length > 0;
      const galleryHtml = hasGallery ? `
        <div class="card-thumb-nav">
          ${product.images.map((img, idx) => `
            <button class="thumb-nav-btn ${idx === 0 ? 'active' : ''}" data-img-src="${getOptimizedProductMedia(img, false)}" data-fallback-src="${img}" data-index="${idx}" aria-label="View image ${idx + 1}">
              <img src="${getOptimizedProductMedia(img, true)}" data-fallback="${img}" alt="thumbnail ${idx + 1}" width="32" height="32" loading="lazy" decoding="async" fetchpriority="low" onerror="if(this.dataset.fallback){this.onerror=null;this.src=this.dataset.fallback;}">
            </button>
          `).join('')}
        </div>
      ` : '';

      // Stock status styling & logic
      const isOutOfStock = product.stockStatus === 'OUT_OF_STOCK';
      const isRestocking = product.stockStatus === 'RESTOCKING_SOON';

      let badgeHtml = '';
      if (isOutOfStock) {
        badgeHtml = '<div class="product-badge out-of-stock">Sold Out</div>';
      } else if (isRestocking) {
        badgeHtml = `<div class="product-badge restocking">⏳ ${product.badgeText || `Restocking in ${product.restockDays || 3} days`}</div>`;
      } else {
        badgeHtml = `<div class="product-badge">${product.badgeText || (product.category === 'raw' ? 'Farm Harvest' : product.category === 'honeycomb' ? 'Honeycomb' : 'Deluxe')}</div>`;
      }

      let restockAlertHtml = '';
      if (isRestocking) {
        restockAlertHtml = `
          <div class="product-restock-alert">
            <span>🍯 ${product.restockNote || `Stock will be restocked within ${product.restockDays || 3} days`}</span>
          </div>
        `;
      }

      let actionsHtml = '';
      if (isOutOfStock) {
        actionsHtml = `
          <button class="btn btn-add-cart btn-disabled" disabled style="opacity:0.55; cursor:not-allowed;">
            Out of Stock
          </button>
          <div class="product-actions-row">
            <button class="btn btn-gold btn-disabled" disabled style="opacity:0.55; cursor:not-allowed;">
              Sold Out
            </button>
            <button class="btn btn-charcoal wa-bulk-order-trigger" title="Inquire for Bulk / Wholesale Orders">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 24 24">
                <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.244 8.477 3.513 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.501-5.734-1.453L0 24zm6.59-4.846c1.6.95 3.188 1.449 4.825 1.451 5.436 0 9.86-4.37 9.864-9.799.002-2.623-1.023-5.09-2.885-6.956C16.63 2.029 14.162.999 11.536.999c-5.438 0-9.863 4.372-9.867 9.802-.001 1.767.487 3.491 1.415 5.011L2.091 22.09l6.556-1.714z" />
              </svg>
              Bulk Inquiry
            </button>
          </div>
        `;
      } else if (isRestocking && !product.canPreorder) {
        actionsHtml = `
          <button class="btn btn-add-cart btn-disabled" disabled style="opacity:0.6; cursor:not-allowed;">
            ⏳ Restocking Soon
          </button>
          <div class="product-actions-row">
            <button class="btn btn-gold btn-disabled" disabled style="opacity:0.6; cursor:not-allowed;">
              Restocking in ${product.restockDays || 3}d
            </button>
            <button class="btn btn-charcoal wa-bulk-order-trigger" title="Inquire for Bulk / Wholesale Orders">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 24 24">
                <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.244 8.477 3.513 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.501-5.734-1.453L0 24zm6.59-4.846c1.6.95 3.188 1.449 4.825 1.451 5.436 0 9.86-4.37 9.864-9.799.002-2.623-1.023-5.09-2.885-6.956C16.63 2.029 14.162.999 11.536.999c-5.438 0-9.863 4.372-9.867 9.802-.001 1.767.487 3.491 1.415 5.011L2.091 22.09l6.556-1.714z" />
              </svg>
              Bulk Inquiry
            </button>
          </div>
        `;
      } else {
        actionsHtml = `
          <div class="product-actions-primary-row">
            <button class="btn btn-add-cart add-to-cart-trigger" title="Add to Cart">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
              </svg>
              <span>${isRestocking ? 'Pre-Order' : 'Add to Cart'}</span>
            </button>
            <button class="btn btn-gold buy-now-trigger" title="Buy Now & Proceed to Checkout">
              <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
              </svg>
              <span>${isRestocking ? 'Pre-Order' : 'Buy Now'}</span>
            </button>
          </div>
          <button class="btn btn-bulk-subtle wa-bulk-order-trigger" title="Inquire for Bulk / Wholesale Orders (10kg+)">
            <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" fill="currentColor" viewBox="0 0 24 24">
              <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.244 8.477 3.513 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.501-5.734-1.453L0 24zm6.59-4.846c1.6.95 3.188 1.449 4.825 1.451 5.436 0 9.86-4.37 9.864-9.799.002-2.623-1.023-5.09-2.885-6.956C16.63 2.029 14.162.999 11.536.999c-5.438 0-9.863 4.372-9.867 9.802-.001 1.767.487 3.491 1.415 5.011L2.091 22.09l6.556-1.714z" />
            </svg>
            <span>Bulk Orders (10kg+)? WhatsApp Us</span>
          </button>
        `;
      }

      // Expandable Artisanal Highlights (collapsed by default for compact cards)
      const featuresHtml = (product.features && product.features.length > 0) ? `
        <div class="product-details-accordion">
          <button
            type="button"
            class="product-details-toggle"
            aria-expanded="false"
            aria-controls="product-details-${product.id}"
          >
            <span class="product-details-toggle-label">Explore Product Details</span>
            <svg class="product-details-chevron" xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
          <div id="product-details-${product.id}" class="product-details-collapse" hidden>
            <div class="product-details-collapse-inner">
              <div class="product-features-panel">
                <div class="features-panel-heading">
                  <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
                  </svg>
                  <span>Artisanal Highlights</span>
                </div>
                <ul class="product-features-list">
                  ${product.features.map(f => `
                    <li>
                      <svg class="feature-check-svg" xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path fill-rule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clip-rule="evenodd" />
                      </svg>
                      <span>${f}</span>
                    </li>
                  `).join('')}
                </ul>
              </div>
            </div>
          </div>
        </div>
      ` : '';

      // Quick chips row
      const chipsHtml = (product.highlights && product.highlights.length > 0) ? `
        <div class="product-chips-row">
          ${product.highlights.map(h => `<span class="product-chip"><span class="chip-dot"></span>${h}</span>`).join('')}
        </div>
      ` : '';

      // Authentic crimson/ruby red maple leaf layers scoped exclusively inside each product showcase frame
      const maplePhaseShift = { p1: 0, p2: -2.1, p3: -4.3, p4: -6.4 }[product.id] || 0;
      const mapleSpecs = [
        { x: '6%', drift: '14px', rot: '165deg', dur: 10.6, delay: -1.4, alpha: 0.76, size: 17, color: '#D12431', extra: false },
        { x: '15%', drift: '-12px', rot: '-145deg', dur: 12.8, delay: -5.9, alpha: 0.64, size: 14, color: '#E13847', extra: true },
        { x: '24%', drift: '10px', rot: '190deg', dur: 13.6, delay: -8.7, alpha: 0.56, size: 13, color: '#B81B27', extra: true },
        { x: '76%', drift: '-11px', rot: '-175deg', dur: 13.2, delay: -3.5, alpha: 0.58, size: 14, color: '#DF2E3D', extra: true },
        { x: '85%', drift: '13px', rot: '150deg', dur: 11.4, delay: -7.2, alpha: 0.72, size: 18, color: '#C81E2B', extra: false },
        { x: '93%', drift: '-14px', rot: '-160deg', dur: 9.8, delay: -4.1, alpha: 0.74, size: 15, color: '#E63946', extra: false }
      ];
      const mapleLeavesHtml = `
        <div class="product-maple-layer" aria-hidden="true">
          ${mapleSpecs.map(m => `
            <span class="product-maple-item${m.extra ? ' product-maple-extra' : ''}" style="--maple-x:${m.x};--maple-drift:${m.drift};--maple-rot:${m.rot};--maple-dur:${m.dur}s;--maple-delay:${(m.delay + maplePhaseShift).toFixed(1)}s;--maple-alpha:${m.alpha};--maple-size:${m.size}px;--maple-color:${m.color};">
              <svg viewBox="0 0 32 32" fill="none"><path d="M16 2.2 L18.2 9.1 L23.5 6.8 L21.4 12.2 L28.5 13.4 L23.8 17.6 L26.2 21.8 L19.4 20.6 L17.3 25.4 L16.7 25.4 L16.7 29.8 L15.3 29.8 L15.3 25.4 L14.7 25.4 L12.6 20.6 L5.8 21.8 L8.2 17.6 L3.5 13.4 L10.6 12.2 L8.5 6.8 L13.8 9.1 Z" fill="currentColor"/><path d="M16 6.2 V25 M16 16.5 L10.2 12.5 M16 16.5 L21.8 12.5 M16 19.6 L9.5 19.2 M16 19.6 L22.5 19.2" stroke="rgba(255,228,220,0.45)" stroke-width="0.9" stroke-linecap="round"/></svg>
            </span>
          `).join('')}
        </div>
      `;

      productCard.innerHTML = `
        ${badgeHtml}
        <button class="wishlist-btn" data-product-id="${product.id}" title="Add to Wishlist">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
          </svg>
        </button>
        <button class="share-product-btn" data-product-id="${product.id}" data-product-name="${product.name}" title="Share this product">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185z" />
          </svg>
        </button>
        <div class="product-media">
          ${mapleLeavesHtml}
          <img src="${getOptimizedProductMedia(product.image, false)}" data-fallback="${product.image}" alt="${product.name}" width="500" height="500" loading="lazy" decoding="async" onerror="if(!this.dataset.retried && this.dataset.fallback){this.dataset.retried='1';this.src=this.dataset.fallback;}else{this.style.display='none'; this.nextElementSibling.style.display='flex';}">
          <div class="media-placeholder" style="display:none;">
            ${product.placeholderIcon}
            <span>${product.name}</span>
          </div>
          ${galleryHtml}
        </div>
        <div class="product-info">
          <div class="product-card-top-row">
            <span class="product-subtitle-tag">${product.subtitle || 'Pure Farm Honey'}</span>

          </div>

          <h3 class="product-title">${product.name}</h3>
          <p class="product-desc">${product.baseDesc}</p>
          
          ${chipsHtml}
          ${featuresHtml}
          ${restockAlertHtml}
          
          <div class="weight-selector">
            ${Object.keys(product.prices).map(size => `
              <button class="weight-pill ${size === defaultSize ? 'active' : ''}" data-size="${size}">${size}</button>
            `).join('')}
          </div>

          <div class="price-qty-row">
            <div class="price-display">
              <span class="price-label">${festiveActive() ? 'Holiday price' : 'Net Price'}</span>
              <h4 class="card-price-text">${jarPrice(sizePrice)}</h4>
              <span class="delivery-notice">${(() => {
                try {
                  const sp = localStorage.getItem('kamadhenu_user_pincode');
                  const safePin = sp ? sp.replace(/\D/g, '').slice(0, 6) : '';
                  return safePin.length === 6 ? `🚚 Deliverable to ${escapeHtml(safePin)}` : '(Delivery charges calculated at checkout)';
                } catch (_) {
                  return '(Delivery charges calculated at checkout)';
                }
              })()}</span>
            </div>
            <div class="apiary-fresh-pill">
              <span class="pulsing-green-dot"></span>
              <span>Apiary Fresh</span>
            </div>
          </div>
          <div class="product-actions">
            ${actionsHtml}
          </div>
        </div>
      `;

      gridFragment.appendChild(productCard);

      // Wire up card thumbnail gallery clicks & automatic slideshow
      if (hasGallery && product.images.length > 1) {
        const thumbBtns = productCard.querySelectorAll('.thumb-nav-btn');
        const mainImg = productCard.querySelector('.product-media > img');
        let currentImgIdx = 0;
        const isTouchOrMobile = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || window.innerWidth < 768;
        
        const switchImage = (index) => {
          currentImgIdx = (index + product.images.length) % product.images.length;
          thumbBtns.forEach(b => b.classList.remove('active'));
          const btn = thumbBtns[currentImgIdx];
          if (btn && mainImg) {
            btn.classList.add('active');
            mainImg.dataset.fallback = btn.dataset.fallbackSrc || '';
            mainImg.dataset.retried = '';
            if (isTouchOrMobile) {
              mainImg.src = btn.dataset.imgSrc;
            } else {
              mainImg.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
              mainImg.style.opacity = '0.7';
              setTimeout(() => {
                mainImg.src = btn.dataset.imgSrc;
                mainImg.style.opacity = '1';
              }, 150);
            }
          }
        };

        // Automatically cycle images only on desktop (skip on touch/mobile to guarantee 60fps buttery scrolling)
        let autoSlideTimer = null;
        const startAutoSlide = () => {
          if (isTouchOrMobile || autoSlideTimer || document.hidden) return;
          autoSlideTimer = setInterval(() => {
            if (!document.hidden && cardIsVisible) switchImage(currentImgIdx + 1);
          }, 7000);
        };
        const stopAutoSlide = () => {
          if (autoSlideTimer) {
            clearInterval(autoSlideTimer);
            autoSlideTimer = null;
          }
        };

        // Slideshow intersection observer and hover pause only on desktop
        let cardIsVisible = false;
        if (!isTouchOrMobile) {
          productCard.addEventListener('mouseenter', stopAutoSlide);
          productCard.addEventListener('mouseleave', () => {
            if (cardIsVisible) startAutoSlide();
          });

          const cardObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
              cardIsVisible = entry.isIntersecting;
              if (cardIsVisible) {
                startAutoSlide();
              } else {
                stopAutoSlide();
              }
            });
          }, { threshold: 0.15 });
          cardObserver.observe(productCard);
        }

        thumbBtns.forEach((btn, idx) => {
          btn.addEventListener('click', (e) => {
            if (e) e.stopPropagation();
            stopAutoSlide();
            switchImage(idx);
            if (cardIsVisible) startAutoSlide();
          });
        });
      }

      // Independent per-card "Explore Product Details" expand/collapse
      const detailsAccordion = productCard.querySelector('.product-details-accordion');
      const detailsToggleBtn = productCard.querySelector('.product-details-toggle');
      const detailsCollapseEl = productCard.querySelector('.product-details-collapse');
      if (detailsAccordion && detailsToggleBtn && detailsCollapseEl) {
        detailsToggleBtn.addEventListener('click', () => {
          const isExpanded = detailsToggleBtn.getAttribute('aria-expanded') === 'true';
          const nextExpanded = !isExpanded;
          detailsToggleBtn.setAttribute('aria-expanded', String(nextExpanded));
          if (nextExpanded) {
            measureStore('view_item', [{ id: product.id, size: selectedSize, qty: 1 }]);
            detailsCollapseEl.hidden = false;
            requestAnimationFrame(() => {
              detailsAccordion.classList.add('is-expanded');
            });
          } else {
            detailsAccordion.classList.remove('is-expanded');
            const onTransitionEnd = (ev) => {
              if (ev.target === detailsCollapseEl && detailsToggleBtn.getAttribute('aria-expanded') === 'false') {
                detailsCollapseEl.hidden = true;
              }
            };
            detailsCollapseEl.addEventListener('transitionend', onTransitionEnd, { once: true });
            // Fallback in case reduced motion disables CSS transitions
            setTimeout(() => {
              if (detailsToggleBtn.getAttribute('aria-expanded') === 'false') {
                detailsCollapseEl.hidden = true;
              }
            }, 320);
          }
        });
      }

      // Setup micro-animations and logic triggers for this card
      const weightPills = productCard.querySelectorAll('.weight-pill');
      const priceText = productCard.querySelector('.card-price-text');
      const waOrder = productCard.querySelector('.wa-order-single-trigger');
      const addToCartBtn = productCard.querySelector('.add-to-cart-trigger');
      const wishlistBtn = productCard.querySelector('.wishlist-btn');

      let selectedSize = defaultSize;

      // Sizing tab clicks
      weightPills.forEach(pill => {
        pill.addEventListener('click', (event) => {
          weightPills.forEach(p => p.classList.remove('active'));
          pill.classList.add('active');
          selectedSize = pill.dataset.size;
          if (event.isTrusted) measureStore('view_item', [{ id: product.id, size: selectedSize, qty: 1 }]);
          if (priceText) {
            priceText.innerHTML = jarPrice(product.prices[selectedSize]);
            if (window.innerWidth > 768) {
              priceText.classList.remove('price-pop');
              void priceText.offsetWidth;
              priceText.classList.add('price-pop');
            }
          }
        });
      });

      // Add to Cart button
      if (addToCartBtn) {
        addToCartBtn.addEventListener('click', (e) => {
          const originalContent = addToCartBtn.innerHTML;
          addToCartBtn.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" style="margin-right:4px;">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg> Added!
          `;
          addToCartBtn.classList.add('btn-added-state');
          
          const isFirstItem = cart.length === 0;
          
          // 1. Add item to cart and defer drawer slide into next frame so tap feedback never stutters
          const added = addItemToCart(product.id, selectedSize, 1, false);
          const festiveAnimated = added && playFestiveCartScene({ ...product, size: selectedSize, source: productCard.querySelector('.product-media > img') }, openCart);
          if (!festiveAnimated) requestAnimationFrame(() => openCart());

          // Existing celebration is the fallback when the festive scene is unavailable.
          if (added && !festiveAnimated && window.CartCelebration) {
            if (!festiveActive()) {
              window.CartCelebration.trigger(addToCartBtn, product, e, isFirstItem);
            } else {
              window.CartCelebration.playChime(isFirstItem);
            }
          }
          
          setTimeout(() => {
            addToCartBtn.innerHTML = originalContent;
            addToCartBtn.classList.remove('btn-added-state');
          }, 1200);
        });
      }

      // Buy Now button
      const buyNowBtn = productCard.querySelector('.buy-now-trigger');
      if (buyNowBtn) {
        buyNowBtn.addEventListener('click', () => {
          if (buyNowBtn.classList.contains('is-ordering')) return;
          buyNowBtn.classList.add('is-ordering');
          const originalContent = buyNowBtn.innerHTML;
          buyNowBtn.innerHTML = `
            <svg class="spin-icon" xmlns="http://www.w3.org/2000/svg" width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" style="margin-right:4px; display:inline-block; vertical-align:middle;">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
            </svg>
            <span>Opening...</span>
          `;
          
          addItemToCart(product.id, selectedSize, 1, false);
          
          if (window.CartCelebration) {
            window.CartCelebration.playChime(false);
          }
          
          setTimeout(() => {
            openCheckout();
            buyNowBtn.innerHTML = originalContent;
            buyNowBtn.classList.remove('is-ordering');
          }, 100);
        });
      }

      // Bulk Orders WhatsApp inquiry trigger
      const bulkOrderBtn = productCard.querySelector('.wa-bulk-order-trigger');
      if (bulkOrderBtn) {
        bulkOrderBtn.addEventListener('click', () => {
          const bulkMsg = `Hello Kamadhenu Honey Farms, I am interested in placing a bulk/wholesale honey order. Please share your bulk pricing and details.`;
          const waUrl = `https://wa.me/${PRIMARY_WHATSAPP}?text=${encodeURIComponent(bulkMsg)}`;
          measureStore('whatsapp_click');
          window.open(waUrl, '_blank');
        });
      }

      // Wishlist toggle click
      if (wishlistBtn) {
        wishlistBtn.addEventListener('click', () => {
          if (wishlist.includes(product.id)) {
            wishlist = wishlist.filter(id => id !== product.id);
            wishlistBtn.classList.remove('active');
          } else {
            wishlist.push(product.id);
            wishlistBtn.classList.add('active');
          }
          saveWishlist();
        });
      }

    });

    productGrid.appendChild(gridFragment);

    // Fire reveal checks on desktop only (mobile shows sections immediately with zero scroll observers)
    if (window.innerWidth > 768) {
      triggerScrollReveal();
    }
  };

  // Universal Share Product click listener (handles regular products and upcoming honeycomb cards)
  let isSharePending = false;
  document.addEventListener('click', async (e) => {
    const shareBtn = e.target.closest('.share-product-btn');
    if (!shareBtn) return;

    e.stopPropagation();
    e.preventDefault();

    if (isSharePending) return;
    isSharePending = true;
    setTimeout(() => { isSharePending = false; }, 1200);

    const productId = shareBtn.dataset.productId;
    const product = productDatabase[productId];
    const productName = shareBtn.dataset.productName || (product ? product.name : 'Pure Honey');
    const shareUrl = `https://kamadhenuhoneyfarms.in/#product-${productId}`;

    // Luxury concise message tailored per product
    let headerTitle = 'Pure Raw Honey';
    let productDesc = 'Harvested fresh & unheated from pristine bee boxes, keeping natural enzymes, pollen & raw goodness intact.';
    let points = '✓ Pure & Natural Raw • Zero Added Sugar\n✓ Natural Immunity & Live Enzyme Rich';

    if (productId === 'p2') {
      headerTitle = 'Dry Fruits Raw Honey';
      productDesc = 'Pure raw apiary honey loaded with premium California almonds, cashews, pistachios & walnuts.';
      points = '✓ Infused with Crunchy Premium Dry Fruits\n✓ Rich in Natural Protein & Daily Vitality';
    } else if (productId === 'p3') {
      headerTitle = 'Bee-Crafted Honeycomb Jar';
      productDesc = 'Built naturally by bees inside the glass jar and filled with pure raw honey — zero human processing.';
      points = '✓ 100% Raw Comb & Liquid Honey Dual Delight\n✓ Edible Natural Beeswax Rich in Propolis';
    } else if (productId === 'p4') {
      headerTitle = 'Honey Cake';
      productDesc = 'Fresh raw honeycomb cut straight from the hive — experience honey sealed in its virgin wax cells.';
      points = '✓ Pure & Natural Raw Honeycomb from the Hive\n✓ Edible Virgin Wax with Wildflower Nectar';
    }

    const professionalMessage = 
`🍯 *${headerTitle}* — Kamadhenu Honey Farms
Pure & Natural Raw Apiary Harvest (Bangalore)

${productDesc}

✨ *Highlights:*
${points}

🚚 Doorstep Delivery Across India • 50% Advance + 50% After Dispatch (Bangalore)
👉 *Order here:* ${shareUrl}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${productName} — Kamadhenu Honey Farms`,
          text: professionalMessage
        });
      } catch (err) {
        if (err.name !== 'AbortError' && err.name !== 'InvalidStateError') {
          console.warn('Share notice:', err);
        }
      } finally {
        isSharePending = false;
      }
    } else {
      try {
        await navigator.clipboard.writeText(professionalMessage);
        shareBtn.title = 'Link copied!';
        const origInner = shareBtn.innerHTML;
        shareBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" width="16" height="16"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>`;
        if (typeof showToast === 'function') {
          showToast(`📋 Professional product details & link copied to clipboard!`);
        }
        setTimeout(() => {
          shareBtn.innerHTML = origInner;
          shareBtn.title = 'Share this product';
        }, 1800);
      } catch {
        window.open(`https://wa.me/?text=${encodeURIComponent(professionalMessage)}`, '_blank');
      }
    }
  });

  // Bind Search events with lightweight 120ms debounce
  if (productSearch) {
    let searchDebounceTimer = null;
    productSearch.addEventListener('input', () => {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(renderProductCards, 120);
    });
  }

  // Bind Filter tabs events
  filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      filterTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      renderProductCards();
    });
  });

  /* ==========================================================================
     Instant Pincode Delivery Estimator
     ========================================================================== */
  const estimatorPincodeInput = document.getElementById('estimatorPincodeInput');
  const btnCheckPincode = document.getElementById('btnCheckPincode');
  const estimatorResultBox = document.getElementById('estimatorResultBox');

  const updateCardDeliveryNotices = (noticeText) => {
    document.querySelectorAll('.delivery-notice').forEach(el => {
      el.textContent = noticeText;
      el.style.color = '#27ae60';
      el.style.fontWeight = '600';
    });
  };

  const checkPincodeSpeed = async (pinRaw) => {
    const pin = (pinRaw || '').toString().trim().replace(/\D/g, '').slice(0, 6);
    if (!estimatorResultBox) return;

    if (pin.length !== 6) {
      estimatorResultBox.className = 'estimator-result-box error';
      estimatorResultBox.innerHTML = '⚠️ Please enter a valid 6-digit Indian postal pincode.';
      estimatorResultBox.style.display = 'block';
      return;
    }

    estimatorResultBox.className = 'estimator-result-box';
    estimatorResultBox.style.display = 'block';
    estimatorResultBox.innerHTML = `<span>⏳ Checking apiary dispatch route for <strong>${pin}</strong>...</span>`;
    if (btnCheckPincode) btnCheckPincode.disabled = true;

    try {
      const res = await fetchWithTimeout('/api/shipping/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pincode: pin,
          items: (cart && cart.length > 0) ? cart : [{ productId: 'p1', weightVariant: '500g', quantity: 1 }]
        })
      }, 7000);

      const data = await res.json();

      if (data.success && data.serviceable) {
        try {
          localStorage.setItem('kamadhenu_user_pincode', pin);
        } catch (_) {}

        const isBangalore = pin.startsWith('560') || pin.startsWith('562');
        const isKarnataka = ['56', '57', '58', '59'].includes(pin.substring(0, 2));

        let highlightHtml = '';
        let badgeNotice = '';

        if (isBangalore) {
          highlightHtml = `
            <div>⚡ <strong>Express Bengaluru Delivery to ${escapeHtml(pin)}:</strong> Expected arrival within <strong>24–48 hours</strong> via ${escapeHtml(data.courierName || 'Bangalore Express Courier')}.</div>
            <div style="margin-top:4px; font-size:0.8rem; color:#2e7d32;">💵 <strong>50% Advance + 50% After Dispatch (UPI)</strong> &amp; Full Online Payment both supported for Bangalore.</div>
          `;
          badgeNotice = `🚚 Est. 24–48 hrs to ${escapeHtml(pin)} (Bangalore)`;
        } else if (isKarnataka) {
          highlightHtml = `
            <div>🚚 <strong>Karnataka Regional Delivery to ${escapeHtml(pin)}:</strong> Expected arrival in <strong>2–3 business days</strong> via ${escapeHtml(data.courierName || 'Regional Courier')}.</div>
            <div style="margin-top:4px; font-size:0.8rem; color:#3A2A18;">📦 Safe double-layered bubble wrap &amp; sturdy cardboard protection for all glass jars.</div>
          `;
          badgeNotice = `🚚 Est. 2–3 Days to ${escapeHtml(pin)}`;
        } else {
          highlightHtml = `
            <div>📦 <strong>Pan-India Safe Delivery to ${escapeHtml(pin)}:</strong> Expected within <strong>${escapeHtml(data.estimatedDays || '3–5 business days')}</strong> via ${escapeHtml(data.courierName || 'National Courier')}.</div>
            <div style="margin-top:4px; font-size:0.8rem; color:#3A2A18;">🛡️ Transit break-free guarantee with certified glass packaging.</div>
          `;
          badgeNotice = `🚚 Est. ${escapeHtml(data.estimatedDays || '3-5 Days')} to ${escapeHtml(pin)}`;
        }

        estimatorResultBox.className = 'estimator-result-box success';
        estimatorResultBox.innerHTML = highlightHtml;
        updateCardDeliveryNotices(badgeNotice);

        if (chkPincodeInput && !chkPincodeInput.value) {
          chkPincodeInput.value = pin;
          updateCodBangaloreAvailability(pin);
        }
      } else {
        estimatorResultBox.className = 'estimator-result-box error';
        estimatorResultBox.innerHTML = `
          <span>❌ Standard delivery is currently not serviceable for <strong>${pin}</strong>.</span>
          <div style="margin-top:4px; font-size:0.8rem;">Need honey delivered here? <a href="https://wa.me/${PRIMARY_WHATSAPP}?text=Hello%20Kamadhenu%20Honey%20Farms%2C%20can%20you%20deliver%20honey%20to%20pincode%20${pin}%3F" target="_blank" style="color:var(--dark-gold); font-weight:700; text-decoration:underline;">Inquire on WhatsApp</a> for special farm dispatch.</div>
        `;
      }
    } catch (err) {
      estimatorResultBox.className = 'estimator-result-box error';
      estimatorResultBox.innerHTML = '⚠️ Unable to check delivery speed at this moment. Please verify connection and try again.';
    } finally {
      if (btnCheckPincode) btnCheckPincode.disabled = false;
    }
  };

  if (estimatorPincodeInput) {
    estimatorPincodeInput.addEventListener('input', (e) => {
      const clean = e.target.value.replace(/\D/g, '').slice(0, 6);
      e.target.value = clean;
      if (clean.length === 6) {
        checkPincodeSpeed(clean);
      }
    });

    estimatorPincodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        checkPincodeSpeed(estimatorPincodeInput.value);
      }
    });
  }

  if (btnCheckPincode) {
    btnCheckPincode.addEventListener('click', () => {
      checkPincodeSpeed(estimatorPincodeInput?.value);
    });
  }

  try {
    const savedPin = localStorage.getItem('kamadhenu_user_pincode');
    if (savedPin && savedPin.length === 6 && estimatorPincodeInput) {
      estimatorPincodeInput.value = savedPin;
      checkPincodeSpeed(savedPin);
    }
  } catch (_) {}

  /* ==========================================================================
     Checkout Modal UI & Razorpay / COD Integration
     ========================================================================== */
  let currentShippingCharge = 0;
  let isShippingCalculated = false;
  let currentShippingDetails = null;
  let pincodeCalculationTimer = null;
  let shippingRequestKey = '';
  let shippingRequestVersion = 0;
  let shippingRequestPending = false;
  let shippingQuoteReceivedAt = 0;

  const chkPincodeInput = document.getElementById('chkPincode');
  const checkoutShippingEl = document.getElementById('checkoutShipping');
  const checkoutShippingNoticeEl = document.getElementById('checkoutShippingNotice');
  const checkoutSubmitBtnText = document.getElementById('checkoutSubmitBtnText');
  const checkoutErrorMsg = document.getElementById('checkoutErrorMsg');

  const showCheckoutError = (msg) => {
    if (!checkoutErrorMsg) return;
    if (msg) {
      const isCancelled = /cancel/i.test(msg);
      checkoutErrorMsg.setAttribute('data-variant', isCancelled ? 'warning' : 'error');
      checkoutErrorMsg.textContent = msg;
      checkoutErrorMsg.style.display = 'flex';
      try {
        checkoutErrorMsg.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (_) {}
      showToast(
        isCancelled ? 'Payment Cancelled' : 'Payment Not Completed',
        msg,
        isCancelled ? 'warning' : 'error'
      );
    } else {
      checkoutErrorMsg.style.display = 'none';
      checkoutErrorMsg.removeAttribute('data-variant');
    }
  };

  const CHECKOUT_DRAFT_KEY = 'kamadhenu_checkout_draft';
  let activeRetryOrder = null;
  let isPaymentRetryMode = false;

  const saveCheckoutDraft = (overrideRetryOrder = undefined) => {
    try {
      if (overrideRetryOrder !== undefined) {
        activeRetryOrder = overrideRetryOrder;
      }
      const activePaymentCard = document.querySelector('.payment-option-card.active');
      const draft = {
        savedAt: Date.now(),
        name: document.getElementById('chkName')?.value || '',
        phone: document.getElementById('chkPhone')?.value || '',
        email: document.getElementById('chkEmail')?.value || '',
        address: document.getElementById('chkAddress')?.value || '',
        area: document.getElementById('chkArea')?.value || '',
        city: document.getElementById('chkCity')?.value || '',
        state: document.getElementById('chkState')?.value || '',
        pincode: document.getElementById('chkPincode')?.value || '',
        landmark: document.getElementById('chkLandmark')?.value || '',
        paymentMethod: activePaymentCard ? activePaymentCard.dataset.method : 'cashfree',
        couponCode: currentCoupon || null,
        activeRetryOrder: activeRetryOrder || null,
      };
      localStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(draft));
    } catch (_) {}
  };

  const clearCheckoutDraft = () => {
    activeRetryOrder = null;
    isPaymentRetryMode = false;
    try {
      localStorage.removeItem(CHECKOUT_DRAFT_KEY);
    } catch (_) {}
  };

  const restoreCheckoutDraft = (fallbackOrderNumber = '', fallbackToken = '') => {
    try {
      const raw = localStorage.getItem(CHECKOUT_DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft && draft.savedAt && (Date.now() - draft.savedAt) <= 2 * 60 * 60 * 1000) {
          const fieldMap = {
            chkName: draft.name,
            chkPhone: draft.phone,
            chkEmail: draft.email,
            chkAddress: draft.address,
            chkArea: draft.area,
            chkCity: draft.city,
            chkState: draft.state,
            chkPincode: draft.pincode,
            chkLandmark: draft.landmark,
          };
          Object.entries(fieldMap).forEach(([id, val]) => {
            const el = document.getElementById(id);
            if (el && typeof val === 'string' && val) el.value = val;
          });
          if (draft.couponCode && !festiveActive()) {
            currentCoupon = draft.couponCode === festiveCode && !festiveActive() ? null : draft.couponCode;
          }
          if (draft.paymentMethod) {
            const cards = document.querySelectorAll('.payment-option-card');
            cards.forEach((card) => {
              const isMatch = card.dataset.method === draft.paymentMethod;
              card.classList.toggle('active', isMatch);
              const radio = card.querySelector('input[type="radio"]');
              if (radio) radio.checked = isMatch;
            });
          }
          if (draft.activeRetryOrder) {
            activeRetryOrder = draft.activeRetryOrder;
          }
        }
      }
    } catch (_) {}

    if (fallbackOrderNumber && (!activeRetryOrder || activeRetryOrder.orderNumber !== fallbackOrderNumber)) {
      activeRetryOrder = {
        orderNumber: fallbackOrderNumber,
        orderAccessToken: fallbackToken || '',
      };
    } else if (activeRetryOrder && fallbackToken && !activeRetryOrder.orderAccessToken) {
      activeRetryOrder.orderAccessToken = fallbackToken;
    }
  };

  const calculateShippingRate = async (pincodeVal) => {
    const cleanPin = (pincodeVal || '').replace(/\D/g, '');

    // Special test pincode 000000 — bypass to free delivery
    if (cleanPin === '000000') {
      shippingRequestVersion++;
      shippingRequestKey = '';
      shippingRequestPending = false;
      isShippingCalculated = true;
      currentShippingCharge = 0;
      currentShippingDetails = { courierName: '🧪 Test Mode', estimatedDays: 'Immediate (Test)' };
      if (checkoutShippingEl) {
        checkoutShippingEl.textContent = 'FREE (Test Mode)';
        checkoutShippingEl.style.color = '#27ae60';
      }
      if (checkoutShippingNoticeEl) checkoutShippingNoticeEl.innerHTML = '🧪 <strong>Test Mode</strong> &bull; Free delivery bypassed';
      renderCheckoutSummary();
      return;
    }

    if (cleanPin.length !== 6) {
      shippingRequestVersion++;
      shippingRequestKey = '';
      shippingRequestPending = false;
      isShippingCalculated = false;
      currentShippingCharge = 0;
      currentShippingDetails = null;
      if (checkoutShippingEl) {
        checkoutShippingEl.textContent = 'Enter 6-digit pincode';
        checkoutShippingEl.style.color = 'var(--dark-gold)';
      }
      if (checkoutShippingNoticeEl) checkoutShippingNoticeEl.textContent = '';
      renderCheckoutSummary();
      return;
    }

    // Don't call API if cart is empty - nothing to calculate
    if (!cart || cart.length === 0) {
      shippingRequestVersion++;
      shippingRequestKey = '';
      shippingRequestPending = false;
      isShippingCalculated = false;
      currentShippingCharge = 0;
      currentShippingDetails = null;
      if (checkoutShippingEl) {
        checkoutShippingEl.textContent = 'Add items to cart first';
        checkoutShippingEl.style.color = '#888';
      }
      if (checkoutShippingNoticeEl) checkoutShippingNoticeEl.textContent = '';
      renderCheckoutSummary();
      return;
    }

    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
    const prefix2 = cleanPin.substring(0, 2);
    const isKarnataka = ['56', '57', '58', '59'].includes(prefix2);
    const reachedThreshold = subtotal >= 999;
    const requestKey = JSON.stringify([cleanPin, subtotal, cart.map(i => [i.id, i.size, i.qty]).sort()]);
    // Input, blur and cart refresh can ask for the same quote. Only one request
    // is needed; reuse a fresh signed result without extending its lifetime.
    if (requestKey === shippingRequestKey && (shippingRequestPending ||
        (currentShippingDetails?.shippingQuote && Date.now() - shippingQuoteReceivedAt < 90000))) return;
    shippingRequestKey = requestKey;
    const requestVersion = ++shippingRequestVersion;
    shippingRequestPending = true;
    currentShippingDetails = null;
    isShippingCalculated = false;
    if (checkoutShippingEl) {
      checkoutShippingEl.innerHTML = '<span style="font-size:0.8rem; color:#888;">Calculating...</span>';
    }

    try {
      const response = await fetchWithTimeout('/api/shipping/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pincode: cleanPin,
          subtotal: subtotal,
          items: cart.map(i => ({
            productId: i.id,
            variant: i.size,
            weightVariant: i.size,
            quantity: i.qty
          }))
        })
      }, 10000);

      const data = await response.json();
      if (requestVersion !== shippingRequestVersion) return;
      if (data.success) {
        shippingQuoteReceivedAt = Date.now();
        currentShippingCharge = Number(data.shippingFee) || 0;
        isShippingCalculated = true;
        currentShippingDetails = data;
        showCheckoutError(null);
        if (checkoutShippingEl) {
          if (currentShippingCharge === 0) {
            checkoutShippingEl.textContent = 'FREE';
            checkoutShippingEl.style.color = '#27ae60';
          } else {
            checkoutShippingEl.textContent = `₹${currentShippingCharge}`;
            checkoutShippingEl.style.color = 'var(--dark-gold)';
          }
        }
        if (checkoutShippingNoticeEl) {
          if (currentShippingCharge === 0) {
            checkoutShippingNoticeEl.innerHTML = `🎉 <strong>FREE Delivery (Karnataka)</strong> &bull; ${escapeHtml(data.courierName || 'Bangalore Express Courier')} (Est. arrival: ${escapeHtml(data.estimatedDays || '1-2 Days')})`;
          } else if (reachedThreshold && !isKarnataka) {
            checkoutShippingNoticeEl.innerHTML = `🚚 <strong>Subsidized Inter-State Courier (₹99)</strong> &bull; ${escapeHtml(data.courierName || 'National Express')} (Est. arrival: ${escapeHtml(data.estimatedDays || '3-5 business days')})`;
          } else {
            checkoutShippingNoticeEl.innerHTML = `🚚 <strong>${escapeHtml(data.courierName || 'Courier Delivery')}</strong> &bull; Est. arrival: ${escapeHtml(data.estimatedDays || '2-4 business days')}`;
          }
        }
      } else {
        isShippingCalculated = false;
        currentShippingCharge = 0;
        currentShippingDetails = null;
        if (checkoutShippingEl) {
          checkoutShippingEl.textContent = 'Not serviceable';
          checkoutShippingEl.style.color = '#c0392b';
        }
        if (checkoutShippingNoticeEl) {
          checkoutShippingNoticeEl.innerHTML = `<span style="color:#c0392b;">${escapeHtml(data.message || 'Delivery is currently unavailable for this pincode.')}</span>`;
        }
      }
    } catch (err) {
      if (requestVersion !== shippingRequestVersion) return;
      console.error('Shipping calculation error, using fallback:', err);
      isShippingCalculated = true;
      if (reachedThreshold) {
        currentShippingCharge = isKarnataka ? 0 : 99;
      } else {
        currentShippingCharge = isKarnataka ? (cleanPin.startsWith('560') || cleanPin.startsWith('562') ? 99 : 75) : 125;
      }
      currentShippingDetails = {
        courierName: isKarnataka ? 'Karnataka Regional Courier' : 'Inter-State Courier',
        estimatedDays: isKarnataka ? '1-2 Days' : '3-5 business days',
        isKarnataka
      };
      if (checkoutShippingEl) {
        checkoutShippingEl.textContent = currentShippingCharge === 0 ? 'FREE' : `₹${currentShippingCharge}`;
        checkoutShippingEl.style.color = currentShippingCharge === 0 ? '#27ae60' : 'var(--dark-gold)';
      }
      if (checkoutShippingNoticeEl) {
        if (currentShippingCharge === 0) {
          checkoutShippingNoticeEl.innerHTML = `🎉 <strong>FREE Delivery (Karnataka)</strong> &bull; Est. arrival: 1-2 Days`;
        } else if (reachedThreshold && !isKarnataka) {
          checkoutShippingNoticeEl.innerHTML = `🚚 <strong>Subsidized Inter-State Courier (₹99)</strong> &bull; Est. arrival: 3-5 business days`;
        } else {
          checkoutShippingNoticeEl.innerHTML = `🚚 <strong>Courier Delivery (₹${currentShippingCharge})</strong> &bull; Est. arrival: 2-4 business days`;
        }
      }
    } finally {
      if (requestVersion === shippingRequestVersion) {
        shippingRequestPending = false;
        renderCheckoutSummary();
      }
    }
  };

  const isBangalorePin = (pin, cityVal) => {
    const clean = (pin || '').replace(/\D/g, '').trim();
    if (clean.length !== 6) return false;
    if (clean.startsWith('560')) return true;
    const rural = ['562106', '562107', '562114', '562120', '562122', '562123', '562125', '562129', '562130', '562135', '562143', '562149', '562157', '562162'];
    if (rural.includes(clean)) return true;
    if (clean.startsWith('562') && cityVal && /bangalore|bengaluru/i.test(cityVal)) return true;
    return false;
  };

  const updateCodBangaloreAvailability = (pinVal) => {
    const city = document.getElementById('chkCity')?.value || '';
    const isBangalore = isBangalorePin(pinVal, city);
    const codCard = document.getElementById('codPaymentCard') || document.querySelector('.payment-option-card[data-method="cod"]');
    const codNotice = document.getElementById('codBangaloreNotice');

    if (codCard) {
      if (isBangalore) {
        codCard.style.opacity = '1';
        codCard.style.pointerEvents = 'auto';
        if (codNotice) codNotice.style.display = 'none';
      } else {
        if (codCard.classList.contains('active')) {
          paymentCards.forEach(c => c.classList.remove('active'));
          const cfCard = document.querySelector('.payment-option-card[data-method="cashfree"]');
          if (cfCard) cfCard.classList.add('active');
        }
        codCard.style.opacity = '0.55';
        codCard.style.pointerEvents = 'none';
        if (codNotice) codNotice.style.display = 'block';
      }
    }
  };

  const autoFillLocationFromPincode = (pinVal) => {
    const clean = (pinVal || '').replace(/\D/g, '').trim();
    if (clean.length < 3) return;

    const chkCity = document.getElementById('chkCity');
    const chkState = document.getElementById('chkState');
    if (!chkCity || !chkState) return;

    const prefix2 = clean.substring(0, 2);
    const prefix3 = clean.substring(0, 3);

    // Auto-detect State
    if (['56', '57', '58', '59'].includes(prefix2)) {
      chkState.value = 'Karnataka';
    } else if (['60', '61', '62', '63', '64'].includes(prefix2)) {
      chkState.value = 'Tamil Nadu';
    } else if (['67', '68', '69'].includes(prefix2)) {
      chkState.value = 'Kerala';
    } else if (['50', '51', '52', '53'].includes(prefix2)) {
      chkState.value = prefix2 === '50' ? 'Telangana' : 'Andhra Pradesh';
    } else if (['40', '41', '42', '43', '44'].includes(prefix2)) {
      chkState.value = 'Maharashtra';
    } else if (['11'].includes(prefix2)) {
      chkState.value = 'Delhi';
    }

    // Auto-detect City
    if (prefix3 === '560') {
      chkCity.value = 'Bengaluru';
    } else if (prefix3 === '570' || prefix3 === '571') {
      chkCity.value = 'Mysuru';
    } else if (prefix3 === '575') {
      chkCity.value = 'Mangaluru';
    } else if (prefix3 === '580') {
      chkCity.value = 'Hubballi-Dharwad';
    } else if (prefix3 === '583') {
      chkCity.value = 'Ballari';
    } else if (prefix3 === '577') {
      chkCity.value = 'Shivamogga';
    } else if (prefix3 === '600') {
      chkCity.value = 'Chennai';
    } else if (prefix3 === '500') {
      chkCity.value = 'Hyderabad';
    } else if (prefix3 === '400') {
      chkCity.value = 'Mumbai';
    } else if (prefix3 === '110') {
      chkCity.value = 'New Delhi';
    }
  };

  const updatePincodeDeliveryBadge = (pincode) => {
    const badge = document.getElementById('pincodeDeliveryBadge');
    if (!badge) return;
    const clean = (pincode || '').replace(/\D/g, '');
    if (clean.length !== 6) {
      badge.style.display = 'none';
      badge.textContent = '';
      return;
    }
    const prefix3 = clean.substring(0, 3);
    const prefix2 = clean.substring(0, 2);

    if (prefix3 === '560' || prefix3 === '562') {
      badge.innerHTML = `<span class="badge-icon">⚡</span> <span><strong>Bangalore Fast Delivery:</strong> Direct farm dispatch within 24–48 hours!</span>`;
      badge.className = 'pincode-delivery-badge badge-bangalore';
      badge.style.display = 'flex';
    } else if (prefix2 === '57' || prefix2 === '58' || prefix2 === '59') {
      badge.innerHTML = `<span class="badge-icon">🚚</span> <span><strong>Karnataka Express:</strong> Safe doorstep courier delivery in 2–3 business days.</span>`;
      badge.className = 'pincode-delivery-badge badge-karnataka';
      badge.style.display = 'flex';
    } else {
      badge.innerHTML = `<span class="badge-icon">📦</span> <span><strong>All-India Delivery:</strong> Cushioned fragile glass packaging, arrives in 3–5 days.</span>`;
      badge.className = 'pincode-delivery-badge badge-national';
      badge.style.display = 'flex';
    }
  };

  if (chkPincodeInput) {
    chkPincodeInput.addEventListener('input', (e) => {
      const val = e.target.value.replace(/\D/g, '').slice(0, 6);
      e.target.value = val;
      autoFillLocationFromPincode(val);
      updateCodBangaloreAvailability(val);
      updatePincodeDeliveryBadge(val);
      clearTimeout(pincodeCalculationTimer);
      if (val.length === 6) {
        pincodeCalculationTimer = setTimeout(() => calculateShippingRate(val), 350);
      } else {
        shippingRequestVersion++;
        shippingRequestKey = '';
        shippingRequestPending = false;
        currentShippingDetails = null;
        isShippingCalculated = false;
        renderCheckoutSummary();
      }
    });

    chkPincodeInput.addEventListener('blur', (e) => {
      const val = e.target.value.replace(/\D/g, '');
      autoFillLocationFromPincode(val);
      updateCodBangaloreAvailability(val);
      updatePincodeDeliveryBadge(val);
      if (val.length === 6) {
        calculateShippingRate(val);
      }
    });
  }

  const chkCityInput = document.getElementById('chkCity');
  if (chkCityInput) {
    chkCityInput.addEventListener('input', () => {
      if (chkPincodeInput) updateCodBangaloreAvailability(chkPincodeInput.value);
    });
  }

  // Pre-warmed Cashfree SDK singleton to eliminate initialization lag on click
  let cachedCashfree = null;
  const getCashfreeSDK = (mode = 'production') => {
    if (typeof window.Cashfree === 'undefined') return null;
    if (!cachedCashfree || cachedCashfree._mode !== mode) {
      try {
        cachedCashfree = window.Cashfree({ mode });
        cachedCashfree._mode = mode;
      } catch (e) {
        console.warn('Cashfree pre-init warning:', e);
      }
    }
    return cachedCashfree;
  };

  // Establish the gateway connection on shopping intent, without creating an order.
  function prepareCashfree() {
    if (!document.getElementById('cashfree-connection')) {
      const link = document.createElement('link');
      link.id = 'cashfree-connection';
      link.rel = 'preconnect';
      link.href = 'https://payments.cashfree.com';
      document.head.appendChild(link);
    }
    if (typeof window.Cashfree === 'function') warmCashfree();
    else document.getElementById('cashfree-sdk')?.addEventListener('load', warmCashfree, { once: true });
  }
  function warmCashfree() {
    getCashfreeSDK('production');
  }

  const openCheckout = () => {
    cart = sanitizeCart(cart);
    if (cart.length && !checkoutModalOverlay.classList.contains('active') && !isPaymentRetryMode) measureStore('begin_checkout', cart);
    closeCart(); // Close drawer
    checkoutModalOverlay.classList.add('active');
    document.body.classList.add('overflow-hidden');
    document.documentElement.classList.add('overflow-hidden');
    updateMobileFloatingCart();

    // Reset any focused element to prevent mobile viewport jump/auto-scroll to center
    if (document.activeElement && typeof document.activeElement.blur === 'function' && document.activeElement.tagName !== 'BODY') {
      try { document.activeElement.blur(); } catch (_) {}
    }

    const checkoutModal = document.querySelector('.checkout-modal');
    const checkoutBody = document.querySelector('.checkout-body');
    if (checkoutModal) checkoutModal.scrollTop = 0;
    if (checkoutBody) checkoutBody.scrollTop = 0;
    if (checkoutModalOverlay) checkoutModalOverlay.scrollTop = 0;

    showCheckoutError(null);
    prepareCashfree();

    if (currentCustomer && currentCustomer.savedAddresses) {
      renderSavedAddresses(currentCustomer.savedAddresses);
    }

    // Auto-fill phone from customer memory if available
    const chkPhone = document.getElementById('chkPhone');
    if (chkPhone && !chkPhone.value) {
      const savedM = localStorage.getItem('kamadhenu_customer_mobile');
      if (savedM) chkPhone.value = savedM;
    }

    if (chkPincodeInput && !chkPincodeInput.value) {
      try {
        const savedPin = localStorage.getItem('kamadhenu_user_pincode');
        if (savedPin) chkPincodeInput.value = savedPin;
      } catch (_) {}
    }
    if (chkPincodeInput && chkPincodeInput.value) {
      autoFillLocationFromPincode(chkPincodeInput.value);
      updateCodBangaloreAvailability(chkPincodeInput.value);
      updatePincodeDeliveryBadge(chkPincodeInput.value);
    }
    renderCheckoutSummary();

    // Reset summary accordion to collapsed by default on mobile
    const summaryCard = document.getElementById('checkoutSummaryCard');
    const summaryArrow = document.getElementById('toggleSummaryArrow');
    const summaryToggle = document.getElementById('checkoutSummaryToggle');
    if (summaryCard) summaryCard.classList.remove('mobile-expanded');
    if (summaryArrow) summaryArrow.classList.remove('rotated');
    if (summaryToggle) summaryToggle.setAttribute('aria-expanded', 'false');

    if (chkPincodeInput && chkPincodeInput.value.trim().length === 6) {
      calculateShippingRate(chkPincodeInput.value.trim());
    }

    // Firmly reset scroll position to top after dynamic rendering pass
    if (checkoutBody) checkoutBody.scrollTop = 0;
    requestAnimationFrame(() => {
      if (checkoutBody) checkoutBody.scrollTop = 0;
      if (checkoutModal) checkoutModal.scrollTop = 0;
    });
    setTimeout(() => {
      if (checkoutBody) checkoutBody.scrollTop = 0;
    }, 50);
  };

  const closeCheckout = () => {
    checkoutModalOverlay.classList.remove('active');
    const isCartOpen = typeof cartDrawer !== 'undefined' && cartDrawer && cartDrawer.classList.contains('active');
    const isNavOpen = typeof mobileNav !== 'undefined' && mobileNav && mobileNav.classList.contains('active');
    if (!isCartOpen && !isNavOpen) {
      document.body.classList.remove('overflow-hidden');
      document.documentElement.classList.remove('overflow-hidden');
    }
    updateMobileFloatingCart();
  };

  window.openCheckout = openCheckout;
  window.closeCheckout = closeCheckout;

  if (checkoutBtn) checkoutBtn.addEventListener('click', openCheckout);
  if (closeCheckoutBtn) closeCheckoutBtn.addEventListener('click', closeCheckout);

  // Render items inside the checkout modal sidebar with real-time controls
  const renderCheckoutSummary = () => {
    if (!checkoutSummaryItems) return;
    checkoutSummaryItems.innerHTML = '';

    if (cart.length === 0) {
      checkoutSummaryItems.innerHTML = '<p style="text-align:center; color:#888; padding:12px 0;">No items in cart.</p>';
      checkoutSubtotalEl.textContent = '₹0';
      if (checkoutDiscountRow) checkoutDiscountRow.style.display = 'none';
      checkoutTotalEl.textContent = '₹0';
      if (checkoutSubmitBtn) checkoutSubmitBtn.disabled = true;
      if (checkoutSubmitBtnText) checkoutSubmitBtnText.textContent = 'Cart is empty';
      const mobileStickyTotal = document.getElementById('mobileStickyTotal');
      if (mobileStickyTotal) mobileStickyTotal.textContent = '₹0';
      const mobileSummaryTogglePrice = document.getElementById('mobileSummaryTogglePrice');
      if (mobileSummaryTogglePrice) mobileSummaryTogglePrice.textContent = '₹0';
      const mobileSummaryItemCount = document.getElementById('mobileSummaryItemCount');
      if (mobileSummaryItemCount) mobileSummaryItemCount.textContent = '0 items';
      const mobileStickyPayBtn = document.getElementById('mobileStickyPayBtn');
      if (mobileStickyPayBtn) mobileStickyPayBtn.disabled = true;
      const mobileStickyPayBtnText = document.getElementById('mobileStickyPayBtnText');
      if (mobileStickyPayBtnText) mobileStickyPayBtnText.textContent = 'Cart is empty';
      return;
    }

    if (checkoutSubmitBtn) checkoutSubmitBtn.disabled = isCheckoutSubmitting && !activeCashfreeStatusCheck;
    const mobileStickyPayBtn = document.getElementById('mobileStickyPayBtn');
    if (mobileStickyPayBtn) mobileStickyPayBtn.disabled = isCheckoutSubmitting && !activeCashfreeStatusCheck;

    cart.forEach((item, index) => {
      const summaryRow = document.createElement('div');
      summaryRow.className = 'checkout-summary-item';
      summaryRow.innerHTML = `
        <div style="flex:1; min-width:0; padding-right:8px;">
          <span class="item-name" title="${escapeHtml(item.name)}" style="display:block; font-weight:600; color:#3A2A18; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(item.name)}</span>
          <span class="item-qty-size" style="font-size:0.75rem; color:#888;">${escapeHtml(item.size)} &bull; ₹${Number(item.price) || 0} each</span>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <div style="display:inline-flex; align-items:center; border:1px solid #d8a64f; border-radius:12px; overflow:hidden; background:#fff;">
            <button type="button" class="checkout-dec-qty" data-index="${index}" title="Decrease quantity" style="border:none; background:transparent; padding:2px 7px; font-weight:700; cursor:pointer; color:#8c6d37; line-height:1;">-</button>
            <span style="font-size:0.78rem; font-weight:700; min-width:16px; text-align:center; color:#3A2A18;">${item.qty}</span>
            <button type="button" class="checkout-inc-qty" data-index="${index}" title="Increase quantity" style="border:none; background:transparent; padding:2px 7px; font-weight:700; cursor:pointer; color:#8c6d37; line-height:1;">+</button>
          </div>
          <span class="item-price" style="font-weight:700; font-size:0.88rem; min-width:50px; text-align:right; color:#27ae60;">₹${item.price * item.qty}</span>
          <button type="button" class="checkout-remove-item" data-index="${index}" title="Remove item" style="border:none; background:transparent; color:#c0392b; cursor:pointer; padding:2px 4px; font-size:0.85rem; line-height:1;">✕</button>
        </div>
      `;
      checkoutSummaryItems.appendChild(summaryRow);
    });

    // Wire up inline quantity & remove triggers in checkout invoice summary
    checkoutSummaryItems.querySelectorAll('.checkout-dec-qty').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const idx = parseInt(btn.dataset.index, 10);
        if (!isNaN(idx) && cart[idx]) {
          measureStore('remove_from_cart', [{ ...cart[idx], qty: 1 }]);
          if (cart[idx].qty > 1) {
            cart[idx].qty--;
          } else {
            cart.splice(idx, 1);
          }
          saveCart();
        }
      };
    });

    checkoutSummaryItems.querySelectorAll('.checkout-inc-qty').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const idx = parseInt(btn.dataset.index, 10);
        if (!isNaN(idx) && cart[idx]) {
          cart[idx].qty++;
          saveCart();
          measureStore('add_to_cart', [{ ...cart[idx], qty: 1 }]);
        }
      };
    });

    checkoutSummaryItems.querySelectorAll('.checkout-remove-item').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const idx = parseInt(btn.dataset.index, 10);
        if (!isNaN(idx) && cart[idx]) {
          measureStore('remove_from_cart', [cart[idx]]);
          cart.splice(idx, 1);
          saveCart();
        }
      };
    });

    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
    checkoutSubtotalEl.textContent = `₹${subtotal}`;

    const couponCalc = calculateCouponDiscount(cart, currentCoupon);
    const discount = couponCalc.discount;
    if (couponCalc.valid && discount > 0) {
      if (checkoutDiscountRow) {
        checkoutDiscountRow.style.display = 'flex';
        checkoutDiscountEl.textContent = `-₹${discount}`;
      }
    } else {
      if (checkoutDiscountRow) checkoutDiscountRow.style.display = 'none';
    }

    const pincodeVal = (document.getElementById('chkPincode')?.value || '').trim();
    const isKarnatakaPin = ['56', '57', '58', '59'].includes(pincodeVal.substring(0, 2));
    const reachedThreshold = subtotal >= 999;
    const shippingCharge = isShippingCalculated ? currentShippingCharge : 0;

    if (checkoutShippingEl) {
      if (!isShippingCalculated) {
        checkoutShippingEl.textContent = pincodeVal.length === 6 ? 'Calculating...' : 'Enter 6-digit pincode';
        checkoutShippingEl.style.color = 'var(--dark-gold)';
      } else if (shippingCharge === 0) {
        checkoutShippingEl.textContent = 'FREE';
        checkoutShippingEl.style.color = '#27ae60';
      } else {
        checkoutShippingEl.textContent = `₹${shippingCharge}`;
        checkoutShippingEl.style.color = 'var(--dark-gold)';
      }
    }

    if (checkoutShippingNoticeEl && currentShippingDetails) {
      if (shippingCharge === 0) {
        const courier = escapeHtml(currentShippingDetails.courierName || 'Bangalore Express Courier');
        const days = escapeHtml(currentShippingDetails.estimatedDays || '1-2 Days');
        checkoutShippingNoticeEl.innerHTML = `🎉 <strong>FREE Delivery (Karnataka)</strong> &bull; ${courier} (Est. arrival: ${days})`;
      } else if (reachedThreshold && !isKarnatakaPin) {
        const courier = escapeHtml(currentShippingDetails.courierName || 'National Express Courier');
        const days = escapeHtml(currentShippingDetails.estimatedDays || '3-5 business days');
        checkoutShippingNoticeEl.innerHTML = `🚚 <strong>Subsidized Inter-State Courier (₹99)</strong> &bull; ${courier} (Est. arrival: ${days})`;
      }
    }

    const finalTotal = Math.max(0, subtotal - discount + shippingCharge);
    checkoutTotalEl.textContent = `₹${finalTotal}`;

    // Mobile Summary and Sticky Checkout elements update
    const mobileStickyTotal = document.getElementById('mobileStickyTotal');
    if (mobileStickyTotal) mobileStickyTotal.textContent = `₹${finalTotal}`;

    const mobileSummaryTogglePrice = document.getElementById('mobileSummaryTogglePrice');
    if (mobileSummaryTogglePrice) mobileSummaryTogglePrice.textContent = `₹${finalTotal}`;

    const totalCartItems = cart.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    const mobileSummaryItemCount = document.getElementById('mobileSummaryItemCount');
    if (mobileSummaryItemCount) {
      mobileSummaryItemCount.textContent = `${totalCartItems} item${totalCartItems > 1 ? 's' : ''}`;
    }

    const mobileStickyPayBtnText = document.getElementById('mobileStickyPayBtnText');

    // Keep payment progress text and buttons disabled while the request is pending.
    if (isCheckoutSubmitting) return;

    // Update submit button text and COD breakdown
    const activePaymentCard = document.querySelector('.payment-option-card.active');
    const paymentMethod = activePaymentCard ? activePaymentCard.dataset.method : 'cashfree';
    const codBreakdownEl = document.getElementById('checkoutCodBreakdown');
    const codAdvanceEl = document.getElementById('checkoutCodAdvance');
    const codRemainingEl = document.getElementById('checkoutCodRemaining');

    if (paymentMethod === 'cod') {
      const advanceAmount = Math.ceil(finalTotal * 0.50);
      const remainingAmount = Math.max(0, finalTotal - advanceAmount);
      if (codBreakdownEl) codBreakdownEl.style.display = 'block';
      if (codAdvanceEl) codAdvanceEl.textContent = `₹${advanceAmount}`;
      if (codRemainingEl) codRemainingEl.textContent = `₹${remainingAmount}`;
      if (checkoutSubmitBtnText) {
        checkoutSubmitBtnText.textContent = isPaymentRetryMode
          ? `Retry Payment • ₹${advanceAmount} Advance`
          : `Pay 50% Advance via Cashfree ₹${advanceAmount} (₹${remainingAmount} via UPI After Dispatch)`;
      }
      if (mobileStickyPayBtnText) {
        mobileStickyPayBtnText.textContent = isPaymentRetryMode
          ? `Retry Payment ₹${advanceAmount} ➔`
          : `Pay 50% Advance ₹${advanceAmount} ➔`;
      }
    } else {
      if (codBreakdownEl) codBreakdownEl.style.display = 'none';
      if (checkoutSubmitBtnText) {
        checkoutSubmitBtnText.textContent = isPaymentRetryMode
          ? `Retry Payment • ₹${finalTotal}`
          : `Pay Securely via Cashfree ₹${finalTotal}`;
      }
      if (mobileStickyPayBtnText) {
        mobileStickyPayBtnText.textContent = isPaymentRetryMode
          ? `Retry Payment ₹${finalTotal} ➔`
          : `Pay Securely ₹${finalTotal} ➔`;
      }
    }
  };

  // Wire up mobile collapsible Order Summary toggle
  const checkoutSummaryToggle = document.getElementById('checkoutSummaryToggle');
  const checkoutSummaryCard = document.getElementById('checkoutSummaryCard');
  const toggleSummaryArrow = document.getElementById('toggleSummaryArrow');
  if (checkoutSummaryToggle && checkoutSummaryCard) {
    checkoutSummaryToggle.addEventListener('click', () => {
      const isExpanded = checkoutSummaryCard.classList.contains('mobile-expanded');
      if (isExpanded) {
        checkoutSummaryCard.classList.remove('mobile-expanded');
        toggleSummaryArrow?.classList.remove('rotated');
        checkoutSummaryToggle.setAttribute('aria-expanded', 'false');
      } else {
        checkoutSummaryCard.classList.add('mobile-expanded');
        toggleSummaryArrow?.classList.add('rotated');
        checkoutSummaryToggle.setAttribute('aria-expanded', 'true');
      }
    });
  }

  // Wire Payment Option Toggles
  const paymentCards = document.querySelectorAll('.payment-option-card');
  paymentCards.forEach(card => {
    card.addEventListener('click', () => {
      paymentCards.forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      renderCheckoutSummary();
    });
  });

  // Handle Checkout submission and Cashfree payment / COD (50% Advance Online)
  if (checkoutForm) {
    checkoutForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isCheckoutSubmitting) {
        if (activeCashfreeStatusCheck) activeCashfreeStatusCheck();
        return;
      }
      activeCashfreeStatusCheck = null;
      const previousPending = readPendingPayment();
      // Ask the server about the original session instead of trapping unpaid mobile
      // customers on the verification screen. Never blindly create another order.
      if (previousPending) activeRetryOrder = previousPending;
      // Restore the previous checkout reference after reload so a retry checks the same order.
      if (!activeRetryOrder) {
        try { activeRetryOrder = JSON.parse(localStorage.getItem(CHECKOUT_DRAFT_KEY) || '{}')?.activeRetryOrder || null; } catch {}
      }
      if (currentCoupon === festiveCode && !festiveActive()) {
        renderCart();
        renderCheckoutSummary();
        showCheckoutError('The holiday offer has ended. Review the updated total before continuing.');
        return;
      }
      isCheckoutSubmitting = true;
      showCheckoutError(null);

      // Gather checkout data
      const name = (document.getElementById('chkName')?.value || '').trim();
      const phone = (document.getElementById('chkPhone')?.value || '').trim();
      const email = (document.getElementById('chkEmail')?.value || '').trim();
      const address = (document.getElementById('chkAddress')?.value || '').trim();
      const area = (document.getElementById('chkArea')?.value || '').trim();
      const city = (document.getElementById('chkCity')?.value || '').trim();
      const state = (document.getElementById('chkState')?.value || '').trim();
      const pincode = (document.getElementById('chkPincode')?.value || '').trim();
      const landmark = (document.getElementById('chkLandmark')?.value || '').trim();
      const activePaymentCard = document.querySelector('.payment-option-card.active');
      const paymentMethod = activePaymentCard ? activePaymentCard.dataset.method : 'cashfree';

      if (!name || !phone || !address || !city || !state || !pincode) {
        isCheckoutSubmitting = false;
        let missingEl = null;
        if (!name) missingEl = document.getElementById('chkName');
        else if (!phone) missingEl = document.getElementById('chkPhone');
        else if (!address) missingEl = document.getElementById('chkAddress');
        else if (!city) missingEl = document.getElementById('chkCity');
        else if (!state) missingEl = document.getElementById('chkState');
        else if (!pincode) missingEl = document.getElementById('chkPincode');

        if (missingEl) {
          missingEl.focus();
          try { missingEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
          missingEl.classList.add('input-error-highlight');
          setTimeout(() => missingEl.classList.remove('input-error-highlight'), 2000);
        }
        showCheckoutError('Please fill in all the required delivery fields (Name, Mobile, Address, City, State, Pincode).');
        return;
      }

      const cleanMobile = phone.replace(/\D/g, '');
      if (cleanMobile.length < 10) {
        isCheckoutSubmitting = false;
        const phoneEl = document.getElementById('chkPhone');
        if (phoneEl) {
          phoneEl.focus();
          try { phoneEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
          phoneEl.classList.add('input-error-highlight');
          setTimeout(() => phoneEl.classList.remove('input-error-highlight'), 2000);
        }
        showCheckoutError('Please enter a valid 10-digit mobile number.');
        return;
      }

      const effectiveEmail = email || `${cleanMobile}@kamadhenuhoneyfarms.in`;

      const cleanPin = pincode.replace(/\D/g, '');
      if (cleanPin.length !== 6) {
        isCheckoutSubmitting = false;
        const pinEl = document.getElementById('chkPincode');
        if (pinEl) {
          pinEl.focus();
          try { pinEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
          pinEl.classList.add('input-error-highlight');
          setTimeout(() => pinEl.classList.remove('input-error-highlight'), 2000);
        }
        showCheckoutError('Please enter a valid 6-digit delivery pincode.');
        return;
      }

      cart = sanitizeCart(cart);
      if (cart.length === 0) {
        isCheckoutSubmitting = false;
        if (checkoutSubmitBtn) checkoutSubmitBtn.disabled = false;
        const mobileStickyPayBtn = document.getElementById('mobileStickyPayBtn');
        if (mobileStickyPayBtn) mobileStickyPayBtn.disabled = false;
        showCheckoutError('Your cart is empty. Please add products to cart.');
        return;
      }

      // Strict Bangalore verification for 50% Advance + 50% After Dispatch
      if (paymentMethod === 'cod' && !isBangalorePin(cleanPin, city)) {
        isCheckoutSubmitting = false;
        showCheckoutError('50% Advance + 50% After Dispatch is currently available only within Bangalore. Please select Pay Online or enter a Bangalore delivery address.');
        return;
      }

      // Verify Cashfree SDK is loaded or accessible
      const cashfreeSdkInstance = getCashfreeSDK('production') || (typeof window.Cashfree !== 'undefined' ? window.Cashfree({ mode: 'production' }) : null);
      if (!cashfreeSdkInstance && typeof window.Cashfree === 'undefined') {
        isCheckoutSubmitting = false;
        showCheckoutError('Cashfree payment SDK could not be loaded. Please check your internet connection and refresh.');
        return;
      }

      if (checkoutSubmitBtn) checkoutSubmitBtn.disabled = true;
      const mobileStickyPayBtn = document.getElementById('mobileStickyPayBtn');
      if (mobileStickyPayBtn) mobileStickyPayBtn.disabled = true;
      const mobileStickyPayBtnText = document.getElementById('mobileStickyPayBtnText');
      if (checkoutSubmitBtnText) {
        checkoutSubmitBtnText.textContent = paymentMethod === 'cod' ? 'Securing 50% advance...' : 'Opening Cashfree...';
      }
      if (mobileStickyPayBtnText) {
        mobileStickyPayBtnText.textContent = paymentMethod === 'cod' ? 'Securing 50% advance...' : 'Opening Cashfree...';
      }

      try {
        saveCheckoutDraft();
        let createData = null;

        // If retrying a previously cancelled/failed order, reuse the same order & Cashfree session when valid
        if (activeRetryOrder && activeRetryOrder.orderNumber) {
          try {
            const retryRes = await fetchWithTimeout('/api/checkout/retry-order', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderNumber: activeRetryOrder.orderNumber,
                token: activeRetryOrder.orderAccessToken || undefined,
                name,
                mobile: cleanMobile,
                email: effectiveEmail,
                addressLine1: address,
                area,
                city,
                state,
                pincode: cleanPin,
                landmark,
                items: cart.map(i => ({
                  productId: i.id,
                  weightVariant: i.size,
                  quantity: i.qty,
                  expectedUnitPrice: i.price
                })),
                couponCode: currentCoupon || undefined,
                shippingQuote: currentShippingDetails?.shippingQuote || undefined,
                paymentMethod: paymentMethod
              })
            }, 15000);
            const retryData = await retryRes.json();
            if (retryRes.status === 409 && retryData.priceChanged === true) { await reviewUpdatedPrices(); return; }

            if (retryData.alreadyPaid) {
              localStorage.removeItem('kamadhenu_pending_order');
              localStorage.removeItem('kamadhenu_pending_order_time');
              // Confirmation clears only the basket that matches this paid order.
              clearCheckoutDraft();
              closeCheckout();
              const tokenParam = retryData.orderAccessToken ? `&token=${encodeURIComponent(retryData.orderAccessToken)}` : '';
              window.location.href = `/order-confirmation?orderNumber=${encodeURIComponent(retryData.orderNumber)}${tokenParam}`;
              return;
            }

            if (retryRes.status === 202 && retryData.closingPreviousSession === true) {
              // Closure may be asynchronous. Keep the updated basket and previous reference,
              // and allow a fresh status check without redirecting to a stale receipt.
              isCheckoutSubmitting = false;
              if (checkoutSubmitBtn) checkoutSubmitBtn.disabled = false;
              if (mobileStickyPayBtn) mobileStickyPayBtn.disabled = false;
              renderCheckoutSummary();
              showCheckoutError(retryData.message || 'Closing your previous payment session. Please wait and retry only if you have not been debited.');
              return;
            }
            if (retryData.pending) {
              closeCheckout();
              redirectToPendingPayment(retryData.orderNumber || activeRetryOrder.orderNumber, retryData.orderAccessToken || activeRetryOrder.orderAccessToken);
              return;
            }

            if (retryRes.ok && retryData.success && retryData.paymentSessionId) {
              createData = retryData;
            } else if (retryRes.status === 404 || retryRes.status === 403) {
              // Stale local reference (deleted test order or missing/foreign token): clear it and start fresh.
              try {
                localStorage.removeItem('kamadhenu_pending_order');
                localStorage.removeItem('kamadhenu_pending_order_time');
                const draft = JSON.parse(localStorage.getItem(CHECKOUT_DRAFT_KEY) || '{}');
                delete draft.activeRetryOrder;
                localStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(draft));
              } catch {}
              activeRetryOrder = null;
            } else if (retryRes.ok && retryData.requiresNewOrder === true && retryData.safeToCreateNewOrder === true) {
              // Only the server's explicit terminal-proof response permits a fresh payment.
              // Keep the cart/form, but remove the closed reference before creating another order.
              try {
                if (localStorage.getItem('kamadhenu_pending_order') === activeRetryOrder.orderNumber) {
                  localStorage.removeItem('kamadhenu_pending_order');
                  localStorage.removeItem('kamadhenu_pending_order_time');
                }
              } catch {}
              saveCheckoutDraft(null);
              isPaymentRetryMode = false;
            } else {
              closeCheckout();
              redirectToPendingPayment(activeRetryOrder.orderNumber, activeRetryOrder.orderAccessToken);
              return;
            }
          } catch (retryErr) {
            console.warn('Previous payment status unavailable; not creating another order:', retryErr);
            closeCheckout();
            redirectToPendingPayment(activeRetryOrder.orderNumber, activeRetryOrder.orderAccessToken);
            return;
          }
        }

        if (!createData) {
          const checkoutAttemptKey = (typeof crypto !== 'undefined' && crypto.randomUUID)
            ? crypto.randomUUID()
            : `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

          const createRes = await fetchWithTimeout('/api/checkout/create-order', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-idempotency-key': checkoutAttemptKey
            },
            body: JSON.stringify({
              name,
              mobile: cleanMobile,
              email: effectiveEmail,
              addressLine1: address,
              area,
              city,
              state,
              pincode: cleanPin,
              landmark,
              items: cart.map(i => ({
                productId: i.id,
                weightVariant: i.size,
                quantity: i.qty,
                expectedUnitPrice: i.price
              })),
              couponCode: currentCoupon || undefined,
              shippingQuote: currentShippingDetails?.shippingQuote || undefined,
              paymentMethod: paymentMethod // 'cashfree' or 'cod'
            })
          }, 15000);

          createData = await createRes.json();
          if (createRes.status === 409 && createData.priceChanged === true) { await reviewUpdatedPrices(); return; }
          if (!createData.success) {
            throw new Error(createData.message || 'Failed to create payment session');
          }
        }

        saveCheckoutDraft({
          orderNumber: createData.orderNumber,
          orderId: createData.orderId,
          cashfreeOrderId: createData.cashfreeOrderId,
          orderAccessToken: createData.orderAccessToken,
          paymentSessionId: createData.paymentSessionId,
          environment: createData.environment,
        });

        // Store customer mobile and order number in localStorage for seamless "My Orders" access
        try {
          localStorage.setItem('kamadhenu_customer_mobile', cleanMobile);
          localStorage.setItem('kamadhenu_last_order', createData.orderNumber);
          localStorage.setItem('kamadhenu_pending_order', createData.orderNumber);
          localStorage.setItem('kamadhenu_pending_order_time', String(Date.now()));
        } catch (e) {}

        const mode = createData.environment === 'production' ? 'production' : 'sandbox';
        const cashfree = getCashfreeSDK(mode) || window.Cashfree({ mode });

        // Keep the merchant page alive on mobile as well as desktop. Cashfree
        // can still choose its documented in-app-browser redirect fallback.
        const checkoutOptions = {
          paymentSessionId: createData.paymentSessionId,
          redirectTarget: '_modal'
        };

        const launchIdentity = {};
        activeCashfreeLaunch = launchIdentity;
        let stopReturnWatcher = () => {};
        let stopSettlementWatcher = () => {};
        let fallbackTimer = null;
        const isCurrentAttempt = () => activeCashfreeLaunch === launchIdentity && isCheckoutSubmitting &&
          readPendingPayment()?.orderNumber === createData.orderNumber &&
          activeRetryOrder?.orderNumber === createData.orderNumber;
        const stopRecovery = () => {
          stopReturnWatcher();
          stopSettlementWatcher();
          if (activeCashfreeLaunch === launchIdentity) activeCashfreeStatusCheck = null;
          if (fallbackTimer !== null) clearTimeout(fallbackTimer);
          fallbackTimer = null;
        };
        let activeVerifyPromise = null;
        const verifyPaymentWithBackend = (fastSingleCheck = false, completedCallback = false) => {
          if (!isCurrentAttempt()) return Promise.resolve({ status: 'STALE' });
          if (activeVerifyPromise) return activeVerifyPromise;
          stopRecovery();
          activeVerifyPromise = (async () => {
            checkoutSubmitBtn.disabled = true;
            const mobileStickyPayBtnModal = document.getElementById('mobileStickyPayBtn');
            if (mobileStickyPayBtnModal) mobileStickyPayBtnModal.disabled = true;
            if (checkoutSubmitBtnText) checkoutSubmitBtnText.textContent = 'Checking payment status...';
            const mobileStickyPayBtnText = document.getElementById('mobileStickyPayBtnText');
            if (mobileStickyPayBtnText) mobileStickyPayBtnText.textContent = 'Checking...';

            let verifyData = null;
            const maxAttempts = fastSingleCheck ? 1 : 2;

            for (let attempt = 1; attempt <= maxAttempts; attempt++) {
              try {
                const verifyRes = await fetchWithTimeout('/api/checkout/verify', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    orderNumber: createData.orderNumber,
                    orderId: createData.orderId,
                    cashfreeOrderId: createData.cashfreeOrderId,
                    token: createData.orderAccessToken
                  })
                }, 10000);

                const data = await verifyRes.json();
                const paid = verifyRes.status === 200 && data.success && data.order?.orderNumber === createData.orderNumber &&
                  ['PAID', 'COD_ADVANCE_PAID', 'COD_BALANCE_PENDING', 'FULLY_PAID'].includes(data.order.paymentStatus);
                const explicitTerminal = verifyRes.status === 200 &&
                  ((data.cancelled === true && data.status === 'CANCELLED') ||
                   (data.failed === true && data.status === 'FAILED'));
                const notStarted = verifyRes.status === 202 && data.status === 'NOT_STARTED' && data.canResume === true;
                if (paid || explicitTerminal || (notStarted && !completedCallback)) { verifyData = data; break; }
                // After Cashfree reports completion, a not-yet-visible attempt
                // is not grounds to unlock another payment. Allow bank sync.
                // Any timeout, missing/invalid status or actual pending response is unconfirmed.
                verifyData = null;
                if (attempt < maxAttempts) await new Promise(r => setTimeout(r, 700));
              } catch (retryErr) {
                if (attempt < maxAttempts) {
                  await new Promise(r => setTimeout(r, 500));
                } else {
                  verifyData = null;
                }
              }
            }

            if (!isCurrentAttempt()) return { status: 'STALE' };
            if (verifyData && verifyData.success) {
              if (window.KamadhenuSound) window.KamadhenuSound.play('order');
              localStorage.removeItem('kamadhenu_pending_order');
              localStorage.removeItem('kamadhenu_pending_order_time');
              clearCheckoutDraft();
              // The confirmation page removes only a basket matching the paid order.
              closeCheckout();
              const targetOrder = verifyData.orderNumber || createData.orderNumber;
              const tokenParam = createData.orderAccessToken ? `&token=${encodeURIComponent(createData.orderAccessToken)}` : '';
              localStorage.setItem('kamadhenu_last_order', targetOrder);
              await new Promise(r => setTimeout(r, 240));
              window.location.replace(`/order-confirmation?orderNumber=${encodeURIComponent(targetOrder)}${tokenParam}`);
              return { status: 'PAID' };
            }

            if (verifyData && (verifyData.failed || verifyData.status === 'FAILED')) {
              return {
                status: 'FAILED',
                message: verifyData.message || 'Cashfree reported this attempt failed. If money was debited, do not pay again; check payment status.'
              };
            }

            if (verifyData && verifyData.cancelled === true && verifyData.status === 'CANCELLED') {
              return { status: 'CANCELLED', message: verifyData.message };
            }
            if (verifyData && verifyData.status === 'NOT_STARTED' && verifyData.canResume === true) {
              return { status: 'NOT_STARTED', message: 'Cashfree has not recorded a payment attempt. You can retry or update your cart. If your account was debited, check payment status before paying again.' };
            }

            closeCheckout();
            redirectToPendingPayment(createData.orderNumber, createData.orderAccessToken, completedCallback);
            return { status: 'PENDING' };
          })().finally(() => {
            activeVerifyPromise = null;
          });
          return activeVerifyPromise;
        };

        const handleNonCompletedPayment = (outcome) => {
          // Keep the reference even if an attempt failed/dropped: the order may still be ACTIVE.
          // Only the server-authorized replacement or successful settlement releases it.
          isPaymentRetryMode = true;
          isCheckoutSubmitting = false;
          checkoutSubmitBtn.disabled = false;
          const mobileStickyPayBtn = document.getElementById('mobileStickyPayBtn');
          if (mobileStickyPayBtn) mobileStickyPayBtn.disabled = false;
          renderCheckoutSummary();
          const msg = outcome && outcome.status === 'FAILED'
            ? (outcome.message || 'Cashfree reported this attempt failed. If money was debited, do not pay again; check payment status.')
            : (outcome?.message || 'Cashfree reported this attempt cancelled. If money was debited, do not pay again; check your payment status.');
          showCheckoutError(msg);
        };

        const handleVerifiedReturn = async (fastSingleCheck = true, completedCallback = false) => {
          const outcome = await verifyPaymentWithBackend(fastSingleCheck, completedCallback);
          if (['CANCELLED', 'FAILED', 'NOT_STARTED'].includes(outcome.status)) {
            handleNonCompletedPayment(outcome);
          }
        };

        // Register before invoking Cashfree, not after the SDK promise resolves.
        // A redirect can freeze this document with isCheckoutSubmitting still true.
        stopReturnWatcher = watchCashfreeReturn(window, document, {
          isCurrent: isCurrentAttempt,
          onForeground: () => checkPendingOrderReconciliation(createData.orderNumber),
          onRestore: () => { void handleVerifiedReturn(); }
        });
        stopSettlementWatcher = watchCashfreeSettlement(window, document, {
          isCurrent: isCurrentAttempt,
          checkConfirmed: () => checkPendingOrderReconciliation(createData.orderNumber, true)
        });
        const offerStatusCheck = () => {
          if (!isCurrentAttempt()) return;
          // If a browser loses the SDK callback, leave a safe check-status
          // action behind the payment modal. Never close live Cashfree on a
          // timer, or send the customer to verification before it opens.
          activeCashfreeStatusCheck = () => {
            if (!isCurrentAttempt()) return;
            stopRecovery();
            closeCheckout();
            redirectToPendingPayment(createData.orderNumber, createData.orderAccessToken);
          };
          if (checkoutSubmitBtn) checkoutSubmitBtn.disabled = false;
          if (mobileStickyPayBtn) mobileStickyPayBtn.disabled = false;
          if (checkoutSubmitBtnText) checkoutSubmitBtnText.textContent = 'Check payment status';
          if (mobileStickyPayBtnText) mobileStickyPayBtnText.textContent = 'Check payment status';
        };

        fallbackTimer = setTimeout(offerStatusCheck, 15000);
        (async () => cashfree.checkout(checkoutOptions))().then(async (result) => {
          if (!isCurrentAttempt() || !isCheckoutSubmitting) { stopRecovery(); return; }
          const outcome = classifyCashfreeModalResult(result);
          if (outcome === 'REDIRECT' || outcome === 'UNKNOWN') {
            // Await the provider return URL / active watchers. An empty SDK
            // resolution is NOT completion and must not bypass payment.
            return;
          }
          if (outcome === 'COMPLETED') {
            await handleVerifiedReturn(false, true);
            return;
          }
          // Explicit close/error: ask Cashfree, never assume it went unpaid.
          await handleVerifiedReturn();
        }).catch(async (cfErr) => {
          console.error('Cashfree checkout exception, checking payment status:', cfErr);
          try {
            await handleVerifiedReturn();
          } catch (_) {
            stopRecovery();
            if (isCurrentAttempt()) { closeCheckout(); redirectToPendingPayment(createData.orderNumber, createData.orderAccessToken); }
          }
        });

      } catch (err) {
        console.error('Cashfree initialization error:', err);
        const pending = readPendingPayment();
        if (pending) { closeCheckout(); redirectToPendingPayment(pending.orderNumber, pending.orderAccessToken); return; }
        showCheckoutError(err.message || 'Error communicating with payment gateway');
        isCheckoutSubmitting = false;
        checkoutSubmitBtn.disabled = false;
        const mobileStickyPayBtn = document.getElementById('mobileStickyPayBtn');
        if (mobileStickyPayBtn) mobileStickyPayBtn.disabled = false;
        renderCheckoutSummary();
      }
    });
  }

  // Restore Checkout Modal with preserved draft & Retry Payment button when returning from cancelled/failed payment
  (() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const checkoutStatus = (params.get('checkoutStatus') || '').toLowerCase();
      if (!['cancelled', 'failed', 'not_started'].includes(checkoutStatus)) return;

      const returnedOrderNumber = (params.get('orderNumber') || '').trim();
      const returnedToken = (params.get('token') || '').trim();

      restoreCheckoutDraft(returnedOrderNumber, returnedToken);
      if (returnedOrderNumber) {
        localStorage.setItem('kamadhenu_pending_order', returnedOrderNumber);
        localStorage.setItem('kamadhenu_pending_order_time', String(Date.now()));
        saveCheckoutDraft();
      }
      isPaymentRetryMode = true;
      openCheckout();
      renderCheckoutSummary();

      const statusMsg = checkoutStatus === 'failed'
        ? 'Cashfree reported this attempt failed. If money was debited, do not pay again; check payment status or contact support.'
        : checkoutStatus === 'not_started'
          ? 'No payment attempt was recorded by Cashfree. You can retry or update your cart. If money was debited, check payment status before paying again.'
          : 'Cashfree reported this attempt cancelled. If money was debited, do not pay again; check payment status or contact support.';
      showCheckoutError(statusMsg);

      // Ensure error banner stays visible on mobile after openCheckout()'s 50ms top-scroll reset
      setTimeout(() => {
        if (checkoutErrorMsg && checkoutErrorMsg.style.display !== 'none') {
          try {
            checkoutErrorMsg.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } catch (_) {}
        }
      }, 120);

      if (window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState({}, '', window.location.pathname || '/');
      }
    } catch (restoreErr) {
      console.warn('Failed to restore checkout state on return:', restoreErr);
    }
  })();

  /* ==========================================================================
     Simulated Order Tracker Logic
     ========================================================================== */
  const openTracker = (prefillOrderId) => {
    closeCart();
    closeOrders();
    trackerModalOverlay.classList.add('active');
    document.body.classList.add('overflow-hidden');
    document.documentElement.classList.add('overflow-hidden');

    const idToUse = (typeof prefillOrderId === 'string' && prefillOrderId.trim())
      ? prefillOrderId.trim().toUpperCase()
      : (localStorage.getItem('kamadhenu_last_order') || '');

    if (trackerInput) {
      if (idToUse) {
        trackerInput.value = idToUse;
      }
      setTimeout(() => trackerInput.focus(), 150);
    }

    if (idToUse && trackerSubmitBtn) {
      setTimeout(() => trackerSubmitBtn.click(), 100);
    }
  };

  const closeTracker = () => {
    trackerModalOverlay.classList.remove('active');
    const isCheckoutOpen = typeof checkoutModalOverlay !== 'undefined' && checkoutModalOverlay && checkoutModalOverlay.classList.contains('active');
    const isCartOpen = typeof cartDrawer !== 'undefined' && cartDrawer && cartDrawer.classList.contains('active');
    const isNavOpen = typeof mobileNav !== 'undefined' && mobileNav && mobileNav.classList.contains('active');
    if (!isCheckoutOpen && !isCartOpen && !isNavOpen) {
      document.body.classList.remove('overflow-hidden');
      document.documentElement.classList.remove('overflow-hidden');
    }
  };

  window.openTracker = openTracker;
  window.closeTracker = closeTracker;

  // Prevent background scroll only when dragging directly on backdrop overlays
  [checkoutModalOverlay, cartOverlay, ordersOverlay, trackerModalOverlay].forEach(el => {
    if (el) {
      el.addEventListener('touchmove', (e) => {
        if (e.target === el && e.cancelable) {
          e.preventDefault();
        }
      }, { passive: false });
    }
  });

  openTrackerBtns.forEach(btn => btn.addEventListener('click', () => openTracker()));
  if (closeTrackerBtn) closeTrackerBtn.addEventListener('click', closeTracker);

  const trackerInput = document.getElementById('trackerInput');
  const trackerSubmitBtn = document.getElementById('trackerSubmitBtn');
  const trackerResults = document.getElementById('trackerResults');

  if (trackerInput && trackerSubmitBtn) {
    trackerInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        trackerSubmitBtn.click();
      }
    });
  }

  if (trackerSubmitBtn) {
    trackerSubmitBtn.addEventListener('click', async () => {
      const orderId = trackerInput.value.trim().toUpperCase();
      trackerResults.classList.remove('active');

      if (!orderId) {
        alert('Please enter your Order ID to track.');
        return;
      }

      trackerSubmitBtn.disabled = true;
      trackerSubmitBtn.textContent = 'Searching...';

      try {
        let orderData = trackingDatabase[orderId];
        let foundDate = orderData ? orderData.date : 'Today';
        let foundStatus = orderData ? orderData.status : 'received';
        let foundSteps = orderData ? orderData.steps : ['received'];

        if (!orderData) {
          // Query live API for database orders
          try {
            let savedMobile = '';
            try { savedMobile = localStorage.getItem('kamadhenu_customer_mobile') || ''; } catch (_) {}
            const mobileParam = savedMobile ? `&mobile=${encodeURIComponent(savedMobile)}` : '';
            const res = await fetch(`/api/orders/track?orderNumber=${encodeURIComponent(orderId)}${mobileParam}`);
            if (res.status === 401) {
              window.location.href = `/track-order?orderNumber=${encodeURIComponent(orderId)}`;
              return;
            }
            const json = await res.json();
            if (json.success && json.order) {
              const o = json.order;
              foundDate = new Date(o.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
              const shipmentStatus = o.shipments && o.shipments[0] ? o.shipments[0].status : o.orderStatus;
              
              if (shipmentStatus === 'DELIVERED') {
                foundStatus = 'out-for-delivery';
                foundSteps = ['received', 'packed', 'shipped', 'out-for-delivery'];
              } else if (shipmentStatus === 'SHIPPED') {
                foundStatus = 'shipped';
                foundSteps = ['received', 'packed', 'shipped'];
              } else if (shipmentStatus === 'PROCESSING' || shipmentStatus === 'CONFIRMED') {
                foundStatus = 'packed';
                foundSteps = ['received', 'packed'];
              } else {
                foundStatus = 'received';
                foundSteps = ['received'];
              }
              orderData = {
                steps: foundSteps,
                status: foundStatus,
                date: foundDate,
                items: o.items,
                total: o.total,
                paymentStatus: o.paymentStatus || 'PAID',
                customerName: o.customerName || '',
                shippingCity: o.shippingCity || '',
                shippingState: o.shippingState || '',
                shippingPincode: o.shippingPincode || '',
                shipment: o.shipment || null
              };
            }
          } catch (e) {
            console.warn('Live tracking API check error:', e);
          }
        }

        if (!orderData) {
          alert(`Order ID "${orderId}" not found in our database. Please double-check your Order Number or connect with WhatsApp support at +91 9980114675.`);
          return;
        }

        // Populate Visual tracker
        document.getElementById('trackIdDisplay').textContent = orderId;
        document.getElementById('trackDateDisplay').textContent = foundDate;
        
        const steps = ['received', 'packed', 'shipped', 'out-for-delivery'];
        steps.forEach(step => {
          const stepEl = document.getElementById(`track-step-${step}`);
          if (!stepEl) return;
          
          stepEl.className = 'tracker-status-step';
          if (foundSteps.includes(step)) {
            stepEl.classList.add('completed');
          }
          if (foundStatus === step) {
            stepEl.classList.add('active');
          }
        });

        const itemsContainer = document.getElementById('trackerItemsContainer');
        if (itemsContainer) {
          const hasItems = orderData.items && orderData.items.length > 0;
          const invoiceUrl = `/order-confirmation?orderNumber=${encodeURIComponent(orderId)}`;
          const waUrl = `https://wa.me/919980114675?text=${encodeURIComponent(`Hi Kamadhenu Honey Farms, I have an inquiry about my order ${orderId}`)}`;

          let statusBadgeColor = '#2f855a';
          let statusBadgeBg = '#c6f6d5';
          if (foundStatus === 'out-for-delivery') {
            statusBadgeColor = '#2b6cb0';
            statusBadgeBg = '#bee3f8';
          } else if (foundStatus === 'received') {
            statusBadgeColor = '#b7791f';
            statusBadgeBg = '#fefcbf';
          }

          const safeTrackUrl = orderData.shipment ? sanitizeUrl(orderData.shipment.trackingUrl) : '';
          itemsContainer.innerHTML = `
            <div style="margin-top:16px; padding-top:14px; border-top:1px dashed rgba(216,166,79,0.45); text-align:left;">
              
              <!-- Order Details Overview Card -->
              <div style="background:#FAF8F5; border:1px solid #ebdcc5; border-radius:12px; padding:12px 14px; margin-bottom:14px; font-size:0.82rem; display:flex; flex-direction:column; gap:6px;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <span style="color:#786c5e; font-weight:600;">Payment Status</span>
                  <span style="font-weight:700; color:${statusBadgeColor}; background:${statusBadgeBg}; padding:2px 10px; border-radius:12px; font-size:0.75rem;">
                    ● ${escapeHtml(orderData.paymentStatus || 'CONFIRMED')}
                  </span>
                </div>
                ${orderData.shippingCity ? `
                  <div style="display:flex; justify-content:space-between; align-items:center; color:#4a5568;">
                    <span style="color:#786c5e;">Delivery Location</span>
                    <span style="font-weight:600; color:#2d3748;">${escapeHtml(orderData.shippingCity)}${orderData.shippingPincode ? ` (${escapeHtml(orderData.shippingPincode)})` : ''}</span>
                  </div>
                ` : ''}
                ${orderData.shipment && orderData.shipment.courierProvider ? `
                  <div style="margin-top:4px; padding:7px 10px; background:#ebf8ff; border:1px solid #bee3f8; border-radius:8px; font-size:0.76rem; color:#2b6cb0; display:flex; justify-content:space-between; align-items:center;">
                    <span>Courier: <b>${escapeHtml(orderData.shipment.courierProvider)}</b> (${escapeHtml(orderData.shipment.trackingNumber || 'Active')})</span>
                    ${safeTrackUrl ? `<a href="${escapeHtml(safeTrackUrl)}" target="_blank" rel="noopener noreferrer" style="color:#2b6cb0; font-weight:700; text-decoration:underline;">Track Courier ↗</a>` : ''}
                  </div>
                ` : ''}
              </div>

              <!-- Ordered Products List -->
              ${hasItems ? `
                <h5 style="font-size:0.85rem; font-weight:700; color:#3A2A18; margin-bottom:8px; text-transform:uppercase; letter-spacing:0.5px;">Ordered Products</h5>
                ${orderData.items.map(it => `
                  <div style="display:flex; justify-content:space-between; align-items:center; padding:7px 0; border-bottom:1px solid #f0eae1; font-size:0.82rem;">
                    <div>
                      <span style="font-weight:700; color:#2d3748;">${escapeHtml(it.productNameSnapshot || 'Honey')}</span>
                      <span style="color:#718096; margin-left:4px;">(${escapeHtml(it.weightVariant)})</span>
                    </div>
                    <div style="text-align:right;">
                      <span style="font-weight:700; color:#8C6219;">Qty: ${Number(it.quantity) || 1}</span>
                      ${it.totalPrice ? `<span style="color:#718096; font-size:0.78rem; margin-left:8px;">(₹${Number(it.totalPrice) || 0})</span>` : ''}
                    </div>
                  </div>
                `).join('')}
              ` : ''}

              <!-- Total Paid -->
              ${orderData.total ? `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; padding:10px 0 6px; font-weight:700; font-size:0.92rem; color:#2d3748; border-top:1px dashed rgba(216,166,79,0.35);">
                  <span>Total Paid</span>
                  <span style="color:#8C6219; font-size:1.05rem; font-weight:800; white-space:nowrap; padding-left:12px;">₹${Number(orderData.total).toLocaleString('en-IN')}</span>
                </div>
              ` : ''}

              <!-- Primary Action: Official Tax Invoice -->
              <div style="margin-top:16px; display:flex; flex-direction:column; gap:9px; align-items:stretch;">
                <a href="${invoiceUrl}" target="_blank" rel="noopener noreferrer" style="display:flex; align-items:center; justify-content:center; gap:8px; width:100%; padding:12px 18px; background:linear-gradient(135deg, #2d3748, #1a202c); color:#ffffff; border-radius:12px; font-size:0.86rem; font-weight:700; text-decoration:none; box-shadow:0 3px 10px rgba(0,0,0,0.15); transition:all 0.2s ease;">
                  <span>📄 View & Download Official Tax Invoice</span>
                  <span style="font-size:0.8rem; opacity:0.85;">↗</span>
                </a>

                ${hasItems ? `
                  <button type="button" class="btn-reorder-all" id="btnTrackerReorder" style="cursor:pointer; width:100%; display:flex; align-items:center; justify-content:center; padding:11px 18px; border-radius:12px; font-size:0.84rem; font-weight:700; background:linear-gradient(135deg, #d8a64f, #c6923b); color:#ffffff; border:none;">
                    🔁 Reorder These Items
                  </button>
                ` : ''}

                <div style="display:flex; justify-content:space-between; align-items:center; padding-top:6px; font-size:0.78rem;">
                  <a href="${waUrl}" target="_blank" rel="noopener noreferrer" style="color:#25d366; font-weight:700; text-decoration:none; display:inline-flex; align-items:center; gap:4px;">
                    <span>💬 WhatsApp Farm Help</span>
                  </a>
                  <a href="https://g.page/r/CXhHm9VpMOH6EBM/review" target="_blank" rel="noopener noreferrer" style="color:#8C6219; font-weight:700; text-decoration:underline;">
                    Review on Google Maps ↗
                  </a>
                </div>
              </div>
            </div>
          `;

          const btnTrackerReorder = document.getElementById('btnTrackerReorder');
          if (btnTrackerReorder && hasItems) {
            btnTrackerReorder.addEventListener('click', () => {
              orderData.items.forEach(it => {
                addItemToCart(it.productId, it.weightVariant, it.quantity, false);
              });
              renderCart();
              updateBadges();
              closeTracker();
              openCart();
              showToast(`Added ${orderData.items.length} product(s) to cart for instant reorder!`);
            });
          }
        }

        trackerResults.classList.add('active');
      } finally {
        trackerSubmitBtn.disabled = false;
        trackerSubmitBtn.textContent = 'Track';
      }
    });
  }

  /* ==========================================================================
     FAQ Accordion Logic (Native HTML5 Details + Smooth Accordion Behavior)
     ========================================================================== */
  const faqDetailsList = document.querySelectorAll('details.faq-item');
  faqDetailsList.forEach(detail => {
    detail.addEventListener('toggle', () => {
      if (detail.open) {
        detail.classList.add('active');
        // Close other FAQ items for accordion behavior
        faqDetailsList.forEach(other => {
          if (other !== detail && other.open) {
            other.removeAttribute('open');
            other.classList.remove('active');
          }
        });
      } else {
        detail.classList.remove('active');
      }
    });
  });

  /* ==========================================================================
     Gallery Sorting Toggles
     ========================================================================== */
  galleryTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      galleryTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      const filterClass = tab.dataset.galleryFilter;

      galleryItems.forEach(item => {
        item.style.display = 'none';
        if (filterClass === 'all' || item.classList.contains(`cat-${filterClass}`)) {
          item.style.display = 'block';
        }
      });
    });
  });

  /* ==========================================================================
     Testimonials Slider Logic
     ========================================================================== */
  const initializeTestimonials = () => {
    const slides = document.getElementById('reviewSlides');
    const pager = document.querySelector('.review-pager');
    if (!slides || !pager) return;

    const [previous, toggle, next] = pager.querySelectorAll('button');
    const status = pager.querySelector('[role="status"]');
    const count = slides.children.length;
    const current = () => Math.round(slides.scrollLeft / slides.clientWidth);
    const move = (step) => {
      const index = (current() + step + count) % count;
      slides.scrollTo({
        left: slides.children[index].offsetLeft - slides.firstElementChild.offsetLeft,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches || Math.abs(index - current()) > 1 ? 'instant' : 'smooth'
      });
    };
    let timer;
    let paused = false;
    let visible = false;
    const restartTimer = () => {
      clearInterval(timer);
      if (visible && !paused && !document.hidden && count > 1) {
        timer = setInterval(() => move(1), 10_000);
      }
    };
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restartTimer();
    }).observe(slides);
    document.addEventListener('visibilitychange', restartTimer);
    toggle.addEventListener('click', () => {
      paused = !paused;
      toggle.setAttribute('aria-label', paused ? 'Resume automatic reviews' : 'Pause automatic reviews');
      toggle.querySelector('path').setAttribute('d', paused ? 'M4 2l10 6-10 6z' : 'M3 2h3v12H3zm7 0h3v12h-3z');
      restartTimer();
    });
    previous.addEventListener('click', () => { move(-1); restartTimer(); });
    next.addEventListener('click', () => { move(1); restartTimer(); });
    slides.addEventListener('touchstart', () => clearInterval(timer), { passive: true });
    slides.addEventListener('touchend', restartTimer, { passive: true });
    slides.addEventListener('touchcancel', restartTimer, { passive: true });
    slides.addEventListener('keydown', restartTimer);
    slides.addEventListener('scroll', () => {
      const label = (current() + 1) + ' / ' + count;
      if (status.textContent !== label) status.textContent = label;
    }, { passive: true });
  };

  /* ==========================================================================
     Intersection Observer (Scroll Animations reveal hooks)
     ========================================================================== */
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('active');
        observer.unobserve(entry.target);
      }
    });
  }, { root: null, rootMargin: '0px 0px -50px 0px', threshold: 0 });

  function triggerScrollReveal() {
    const reveals = document.querySelectorAll('.reveal');
    reveals.forEach(reveal => {
      if (!reveal.classList.contains('observed-reveal')) {
        reveal.classList.add('observed-reveal');
        revealObserver.observe(reveal);
      }
    });
  }

  /* ==========================================================================
     Inquiry Contact Form Submission Handler
     ========================================================================== */
  const contactForm = document.getElementById('contactForm');
  if (contactForm) {
    contactForm.addEventListener('submit', (e) => {
      e.preventDefault();
      
      const name = document.getElementById('cntName').value.trim();
      const phone = document.getElementById('cntPhone').value.trim();
      const message = document.getElementById('cntMsg').value.trim();

      if (!name || !phone || !message) {
        alert('Please fill out all the fields in the inquiry form.');
        return;
      }

      // Compile details to send directly on WhatsApp
      const inquiryText = `🌾 *KAMADHENU HONEY FARMS INQUIRY* 🌾\n` +
        `----------------------------------------\n` +
        `• *Name:* ${name}\n` +
        `• *Phone:* ${phone}\n` +
        `----------------------------------------\n` +
        `💬 *Message:*\n` +
        `"${message}"\n` +
        `----------------------------------------\n` +
        `Hi Kamadhenu Honey Farms, I submitted this message on your website contact form. Please advise!`;

      const waUrl = `https://wa.me/${PRIMARY_WHATSAPP}?text=${encodeURIComponent(inquiryText)}`;
      measureStore('whatsapp_click');
      window.open(waUrl, '_blank');

      contactForm.reset();
      alert(`Thank you, ${name}! Your inquiry has been compiled. We have opened WhatsApp to connect you directly with our customer care representative.`);
    });
  }

  /* ==========================================================================
     Honeycomb Active Product Actions & Live Price Synchronization
     ========================================================================== */
  // Sync live configured price from productDatabase to cards
  document.querySelectorAll('.upcoming-price-display').forEach(el => {
    const pid = el.dataset.productId;
    if (productDatabase[pid] && productDatabase[pid].prices['500g']) {
      el.textContent = `₹${productDatabase[pid].prices['500g']}`;
    }
  });

  // Add to Cart for Honeycomb Products
  const upcomingAddBtns = document.querySelectorAll('.upcoming-add-cart-btn');
  upcomingAddBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const pid = btn.dataset.productId;
      const size = btn.dataset.size || '500g';
      const orig = btn.innerHTML;
      btn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" style="margin-right:4px;">
          <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg> Added!
      `;
      btn.classList.add('btn-added-state');

      const isFirstItem = cart.length === 0;
      const added = addItemToCart(pid, size, 1, false);
      const festiveAnimated = added && playFestiveCartScene({ ...productDatabase[pid], size, source: btn }, openCart);
      if (!festiveAnimated) openCart();

      if (added && !festiveAnimated && window.CartCelebration && productDatabase[pid]) {
        if (!festiveActive()) {
          window.CartCelebration.trigger(btn, productDatabase[pid], e, isFirstItem);
        } else {
          window.CartCelebration.playChime(isFirstItem);
        }
      }

      setTimeout(() => {
        btn.innerHTML = orig;
        btn.classList.remove('btn-added-state');
      }, 1200);
    });
  });

  // Buy Now for Honeycomb Products
  const upcomingBuyNowBtns = document.querySelectorAll('.upcoming-buy-now-btn');
  upcomingBuyNowBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.classList.contains('is-ordering')) return;
      btn.classList.add('is-ordering');
      const orig = btn.innerHTML;
      btn.innerHTML = `
        <svg class="spin-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" style="margin-right:4px; display:inline-block; vertical-align:middle;">
          <path stroke-linecap="round" stroke-linejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
        </svg>
        <span>Opening...</span>
      `;
      const pid = btn.dataset.productId;
      const size = btn.dataset.size || '500g';
      addItemToCart(pid, size, 1, false);
      if (window.CartCelebration) {
        window.CartCelebration.playChime(false);
      }
      setTimeout(() => {
        openCheckout();
        btn.innerHTML = orig;
        btn.classList.remove('is-ordering');
      }, 100);
    });
  });

  /* ==========================================================================
     Premium Interactions (Preloader, Parallax, Tilt, Counters)
     ========================================================================== */
  const preloader = document.getElementById('preloader');
  if (preloader) {
    const hidePreloader = () => {
      if (!preloader.classList.contains('hidden')) {
        preloader.classList.add('hidden');
        document.body.classList.add('loaded');
        setTimeout(() => preloader.remove(), 800);
      }
    };
    
    // Fallback: hide preloader after 2.5s even if window hasn't loaded
    const fallbackTimer = setTimeout(hidePreloader, 2500);

    window.addEventListener('load', () => {
      clearTimeout(fallbackTimer);
      setTimeout(hidePreloader, 300);
    });
  }

  if (backToTopBtn) {
    backToTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  const animateCounters = () => {
    const counters = document.querySelectorAll('.stat-number[data-target]');
    counters.forEach(counter => {
      const target = parseInt(counter.dataset.target);
      const suffix = counter.dataset.suffix || '';
      const duration = 2000;
      const startTime = performance.now();
      
      const easeOutQuart = t => 1 - Math.pow(1 - t, 4);
      
      const updateCounter = (currentTime) => {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easedProgress = easeOutQuart(progress);
        const current = Math.floor(easedProgress * target);
        counter.textContent = current + suffix;
        if (progress < 1) requestAnimationFrame(updateCounter);
      };
      requestAnimationFrame(updateCounter);
    });
  };

  const statsSection = document.querySelector('.stats-showcase');
  if (statsSection) {
    const statsObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          animateCounters();
          statsObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.3 });
    statsObserver.observe(statsSection);
  }

  /* ==========================================================================
     High-Performance Unified Tilt & Dynamic Lighting (Cached Rect, Zero Layout Thrash)
     ========================================================================== */
  const addTiltAndLightingEffect = () => {
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 992 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cards = document.querySelectorAll('.product-card, .glass-card, .benefit-card');
    cards.forEach(card => {
      let ticking = false;
      let cachedRect = null;
      const isTiltable = card.classList.contains('product-card') || card.classList.contains('glass-card');

      card.addEventListener('mouseenter', () => {
        cachedRect = card.getBoundingClientRect();
      }, { passive: true });

      card.addEventListener('mousemove', (e) => {
        if (!ticking) {
          window.requestAnimationFrame(() => {
            if (!cachedRect) cachedRect = card.getBoundingClientRect();
            const x = e.clientX - cachedRect.left;
            const y = e.clientY - cachedRect.top;
            const w = cachedRect.width || 1;
            const h = cachedRect.height || 1;

            card.style.setProperty('--mouse-x', `${((x / w) * 100).toFixed(1)}%`);
            card.style.setProperty('--mouse-y', `${((y / h) * 100).toFixed(1)}%`);

            if (isTiltable) {
              const centerX = w / 2;
              const centerY = h / 2;
              const rotateX = (((y - centerY) / centerY) * -3).toFixed(2);
              const rotateY = (((x - centerX) / centerX) * 3).toFixed(2);
              card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
            }
            ticking = false;
          });
          ticking = true;
        }
      }, { passive: true });

      card.addEventListener('mouseleave', () => {
        cachedRect = null;
        if (isTiltable) card.style.transform = '';
      }, { passive: true });
    });
  };

  const addTiltEffect = addTiltAndLightingEffect;
  const addDynamicLighting = () => {};

  /* ==========================================================================
     Upcoming Products — 3D Gallery & Cinematic Interactions
     ========================================================================== */
  const initializeUpcomingGallery = () => {

    /* ---- Per-card gallery with crossfade ---- */
    const initCardGallery = (card) => {
      if (!card) return;

      const thumbBtns = card.querySelectorAll('.thumb-nav-btn');
      const mainImg   = card.querySelector('.upcoming-media-placeholder .upcoming-main-img');

      if (thumbBtns.length === 0 || !mainImg) return;

      const switchImage = (index) => {
        thumbBtns.forEach(b => b.classList.remove('active'));
        const btn = thumbBtns[index];
        if (btn) {
          btn.classList.add('active');
          mainImg.classList.remove('fade-switch');
          void mainImg.offsetWidth; // trigger reflow for re-animation
          mainImg.src = btn.dataset.imgSrc;
          mainImg.classList.add('fade-switch');
        }
      };

      thumbBtns.forEach((btn, idx) => {
        btn.addEventListener('click', (e) => {
          if (e) e.stopPropagation();
          switchImage(idx);
        });
      });

      // Auto-play gallery on non-touch desktop only
      if (thumbBtns.length > 1 && window.innerWidth > 992 && !('ontouchstart' in window) && navigator.maxTouchPoints === 0) {
        let currentIndex = 0;
        setInterval(() => {
          if (!navigator.onLine) return; // Skip image switch when offline or disconnected
          currentIndex = (currentIndex + 1) % thumbBtns.length;
          switchImage(currentIndex);
        }, 6000);
      }
    };

    const flagshipCard = document.querySelector('.upcoming-card.flagship-card');
    initCardGallery(flagshipCard);

    const upcomingCards = document.querySelectorAll('.upcoming-card');
    if (upcomingCards.length > 1) initCardGallery(upcomingCards[1]);
  };

  /* ---- 3D Mouse-Tracking Card Tilt ---- */
  const initUpcoming3DTilt = () => {
    const cards = document.querySelectorAll('.upcoming-card');
    if (!cards.length) return;
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 992 || window.matchMedia('(max-width: 992px)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const MAX_TILT  = 8;
    const MAX_SHIFT = 4;

    cards.forEach(card => {
      const content = card.querySelector('.upcoming-content');
      const media   = card.querySelector('.upcoming-media-placeholder');
      let raf       = null;
      let cachedRect = null;

      const applyTilt = (rx, ry, progress) => {
        card.style.transform = `perspective(1200px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(${(progress * 6).toFixed(1)}px)`;
        if (content) content.style.transform = `translate3d(${(-ry * MAX_SHIFT / MAX_TILT).toFixed(1)}px, ${(rx * MAX_SHIFT / MAX_TILT).toFixed(1)}px, 0)`;
        if (media)   media.style.transform   = `translate3d(${(ry * 2 / MAX_TILT).toFixed(1)}px, ${(-rx * 2 / MAX_TILT).toFixed(1)}px, 0)`;
      };

      const resetTilt = () => {
        card.style.transform  = '';
        if (content) content.style.transform = '';
        if (media)   media.style.transform   = '';
      };

      card.addEventListener('mouseenter', () => {
        card.style.transition = 'none';
        cachedRect = card.getBoundingClientRect();
      }, { passive: true });

      card.addEventListener('mousemove', (e) => {
        if (raf) cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          if (!cachedRect) cachedRect = card.getBoundingClientRect();
          const w = cachedRect.width || 1;
          const h = cachedRect.height || 1;
          const dx       = e.clientX - (cachedRect.left + w / 2);
          const dy       = e.clientY - (cachedRect.top  + h / 2);
          const rx       = -(dy / (h / 2)) * MAX_TILT;
          const ry       =  (dx / (w / 2)) * MAX_TILT;
          const progress =  Math.min(1, Math.hypot(dx / w, dy / h));
          applyTilt(rx, ry, progress);
        });
      }, { passive: true });

      card.addEventListener('mouseleave', () => {
        if (raf) cancelAnimationFrame(raf);
        cachedRect = null;
        card.style.transition = 'transform 0.5s cubic-bezier(0.16,1,0.3,1)';
        resetTilt();
        setTimeout(() => { card.style.transition = ''; }, 500);
      }, { passive: true });
    });
  };

  /* ---- Floating Gold Particle Canvas ---- */
  const initUpcomingParticles = () => {
    if (window.innerWidth < 768 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; // Skip heavy canvas loop on mobile or low power
    const section = document.querySelector('.upcoming-products');
    if (!section) return;

    const canvas = document.createElement('canvas');
    canvas.classList.add('upcoming-particle-canvas');
    canvas.setAttribute('aria-hidden', 'true');
    section.insertBefore(canvas, section.firstChild);

    const ctx = canvas.getContext('2d');

    const resize = () => {
      canvas.width  = section.offsetWidth;
      canvas.height = section.offsetHeight;
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    class Particle {
      constructor() { this.reset(true); }
      reset(initial = false) {
        this.x        = Math.random() * canvas.width;
        this.y        = initial ? Math.random() * canvas.height : canvas.height + 10;
        this.r        = 0.8 + Math.random() * 1.8;
        this.vx       = (Math.random() - 0.5) * 0.4;
        this.vy       = -(0.3 + Math.random() * 0.7);
        this.alpha    = 0;
        this.maxAlpha = 0.25 + Math.random() * 0.4;
        this.life     = 0;
        this.maxLife  = 120 + Math.random() * 160;
        this.gold     = Math.random() > 0.35;
      }
      update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life++;
        const t    = this.life / this.maxLife;
        this.alpha = t < 0.2 ? (t / 0.2) * this.maxAlpha
                   : t > 0.7 ? ((1 - t) / 0.3) * this.maxAlpha
                   : this.maxAlpha;
        if (this.life >= this.maxLife || this.y < -10) this.reset();
      }
      draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
        ctx.fillStyle = this.gold ? `rgba(216,166,79,${this.alpha})` : `rgba(255,220,120,${this.alpha * 0.6})`;
        ctx.fill();
      }
    }

    const particles = Array.from({ length: 18 }, () => new Particle());
    let rafId = null;

    const loop = () => {
      if (document.hidden) {
        rafId = null;
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => { p.update(); p.draw(); });
      rafId = requestAnimationFrame(loop);
    };

    // Only animate when visible, avoiding duplicate loops
    const io = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) {
        if (!rafId) loop();
      } else {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      }
    }, { threshold: 0.05 });
    io.observe(section);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    });
  };

  /* ---- Cinematic Card Entrance (scroll-triggered) ---- */
  const initUpcomingEntrance = () => {
    const cards = document.querySelectorAll('.upcoming-grid .upcoming-card');
    if (!cards.length) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        const idx  = Array.from(cards).indexOf(card);
        card.style.animation      = `${idx === 0 ? 'upcomingCardEntrance' : 'upcomingCard2Entrance'} 0.9s cubic-bezier(0.16,1,0.3,1) forwards`;
        card.style.animationDelay = `${idx * 0.15}s`;
        observer.unobserve(card);
      });
    }, { threshold: 0.12 });

    cards.forEach(card => {
      card.style.opacity = '0';
      observer.observe(card);
    });
  };

  /* ==========================================================================
     Kamadhenu Premium Web Audio Sound Engine (Zero-Asset Harmonic Chimes)
     ========================================================================== */
  window.KamadhenuSound = {
    audioCtx: null,
    lastScratchTs: 0,
    getContext: function() {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    },
    play: function(cue) {
      try {
        const ctx = this.getContext();
        if (!ctx) return;
        const now = ctx.currentTime;

        if (cue === 'scratch') {
          const ts = Date.now();
          if (ts - this.lastScratchTs < 110) return;
          this.lastScratchTs = ts;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(1400 + Math.random() * 450, now);
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.018, now + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.05);
          return;
        }

        const presets = {
          cartFirst: { freqs: [523.25, 659.25, 783.99, 1046.50], step: 0.06, dur: 0.36, vol: 0.08, type: 'sine' },
          cart:      { freqs: [1046.50, 1318.51], step: 0.06, dur: 0.30, vol: 0.07, type: 'sine' },
          flip:      { freqs: [392.00, 587.33], step: 0.055, dur: 0.24, vol: 0.05, type: 'triangle' },
          copy:      { freqs: [880.00, 1174.66], step: 0.045, dur: 0.20, vol: 0.05, type: 'sine' },
          coupon:    { freqs: [659.25, 830.61, 987.77], step: 0.06, dur: 0.34, vol: 0.07, type: 'sine' },
          treasure:  { freqs: [587.33, 739.99, 880.00, 1174.66, 1479.98], step: 0.055, dur: 0.42, vol: 0.075, type: 'sine' },
          order:     { freqs: [523.25, 659.25, 783.99, 987.77, 1046.50], step: 0.065, dur: 0.50, vol: 0.085, type: 'sine' }
        };

        const p = presets[cue] || presets.cart;
        p.freqs.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = p.type;
          const t0 = now + idx * p.step;
          osc.frequency.setValueAtTime(freq, t0);
          gain.gain.setValueAtTime(0, t0);
          gain.gain.linearRampToValueAtTime(p.vol, t0 + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + p.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + p.dur + 0.04);
        });
      } catch (e) {}
    }
  };

  /* ==========================================================================
     Add to Cart Premium Celebration System (GPU Accelerated & Synchronized)
     ========================================================================== */
  window.CartCelebration = {
    canvas: null,
    ctx: null,
    particles: [],
    animationFrameId: null,
    audioCtx: null,
    toastTimeout: null,

    initCanvas: function() {
      if (this.canvas) return;
      this.canvas = document.createElement('canvas');
      this.canvas.id = 'cart-confetti-canvas';
      document.body.appendChild(this.canvas);
      this.ctx = this.canvas.getContext('2d');
      
      let confettiResizeTimer = null;
      const resize = () => {
        if (this.canvas) {
          this.canvas.width = window.innerWidth;
          this.canvas.height = window.innerHeight;
        }
      };
      resize();
      window.addEventListener('resize', () => {
        clearTimeout(confettiResizeTimer);
        confettiResizeTimer = setTimeout(resize, 200);
      }, { passive: true });
    },

    trigger: function(button, product, event, isFirstItem) {
      const isMobile = window.innerWidth <= 768 || (navigator.maxTouchPoints > 0 && window.innerWidth <= 992);

      if (isMobile) {
        // Mobile zero-lag path: never block the opening cart drawer with canvas, fly-image clones, or offsetWidth reflows
        this.showToast(product && product.name);
        setTimeout(() => this.playChime(isFirstItem), 32);
        return;
      }

      // 1. Play subtle chime safely
      this.playChime(isFirstItem);
      
      // 2. Click ripple
      const btnRect = button.getBoundingClientRect();
      const clickX = event && event.clientX ? event.clientX : (btnRect.left + btnRect.width / 2);
      const clickY = event && event.clientY ? event.clientY : (btnRect.top + btnRect.height / 2);
      this.triggerGlowRipple(clickX, clickY, isFirstItem);
      
      // 3. Lightweight particle burst
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.initCanvas();
        this.spawnParticles(clickX, clickY, isFirstItem, isMobile);
      }
      
      // 4. GPU-accelerated flying image clone to header cart
      this.flyImage(button, product);
    },

    playChime: function(isFirstItem) {
      if (window.KamadhenuSound) {
        window.KamadhenuSound.play(isFirstItem ? 'cartFirst' : 'cart');
      }
    },

    triggerGlowRipple: function(x, y, isFirstItem) {
      const ripple = document.createElement('div');
      ripple.className = 'cart-glow-ripple' + (isFirstItem ? ' first-item' : '');
      ripple.style.left = x + 'px';
      ripple.style.top = y + 'px';
      document.body.appendChild(ripple);
      
      requestAnimationFrame(() => {
        ripple.classList.add('active');
      });
      
      setTimeout(() => {
        ripple.remove();
      }, 800);
    },

    spawnParticles: function(startX, startY, isFirstItem, isMobile) {
      const colors = ['#FFD07F', '#D8A64F', '#B6852F', '#E5A93B', '#FCE8B2'];
      const count = isMobile ? 12 : 28;

      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * 6;
        this.particles.push({
          type: 'confetti',
          x: startX,
          y: startY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (2 + Math.random() * 3),
          size: 3 + Math.random() * 4,
          color: colors[Math.floor(Math.random() * colors.length)],
          opacity: 1,
          decay: 0.025 + Math.random() * 0.02,
          gravity: 0.25,
          drag: 0.95,
          rotation: Math.random() * Math.PI,
          rotSpeed: -0.1 + Math.random() * 0.2
        });
      }

      this.startLoop();
    },

    startLoop: function() {
      if (this.animationFrameId) return;
      
      const loop = () => {
        if (!this.canvas || !this.ctx) return;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        for (let i = this.particles.length - 1; i >= 0; i--) {
          const p = this.particles[i];
          p.vx *= p.drag;
          p.vy *= p.drag;
          p.vy += p.gravity;
          p.x += p.vx;
          p.y += p.vy;
          p.opacity -= p.decay;
          p.rotation += p.rotSpeed;
          
          if (p.opacity <= 0) {
            this.particles.splice(i, 1);
            continue;
          }
          
          this.ctx.save();
          this.ctx.globalAlpha = p.opacity;
          this.ctx.translate(p.x, p.y);
          this.ctx.rotate(p.rotation);
          this.ctx.fillStyle = p.color;
          this.ctx.beginPath();
          this.ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          this.ctx.fill();
          this.ctx.restore();
        }
        
        if (this.particles.length > 0) {
          this.animationFrameId = requestAnimationFrame(loop);
        } else {
          this.animationFrameId = null;
        }
      };
      
      this.animationFrameId = requestAnimationFrame(loop);
    },

    flyImage: function(button, product) {
      const productCard = button.closest('.product-card');
      const imgEl = productCard ? productCard.querySelector('.product-media img') : null;
      const cartBtn = document.querySelector('.open-cart-btn');
      
      if (!cartBtn) {
        this.cartImpact(product.name);
        return;
      }
      
      const targetRect = cartBtn.getBoundingClientRect();
      const startRect = imgEl ? imgEl.getBoundingClientRect() : button.getBoundingClientRect();
      
      const flyImg = document.createElement('img');
      flyImg.src = (imgEl && imgEl.src) ? imgEl.src : (product.image || 'assets/raw_honey.jpg');
      flyImg.className = 'cart-fly-img';
      
      const startW = Math.min(startRect.width, 100);
      const startH = Math.min(startRect.height, 100);
      const startX = startRect.left + (startRect.width - startW) / 2;
      const startY = startRect.top + (startRect.height - startH) / 2;
      
      flyImg.style.width = startW + 'px';
      flyImg.style.height = startH + 'px';
      flyImg.style.left = startX + 'px';
      flyImg.style.top = startY + 'px';
      flyImg.style.transform = 'translate3d(0,0,0) scale(1) rotate(0deg)';
      flyImg.style.opacity = '1';
      
      document.body.appendChild(flyImg);
      
      const destX = targetRect.left + targetRect.width / 2 - (startW / 2);
      const destY = targetRect.top + targetRect.height / 2 - (startH / 2);
      const deltaX = destX - startX;
      const deltaY = destY - startY;
      
      // Pure GPU-accelerated CSS flight transition
      requestAnimationFrame(() => {
        flyImg.style.transition = 'transform 0.65s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.65s ease';
        flyImg.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0) scale(0.25) rotate(360deg)`;
        flyImg.style.opacity = '0.5';
      });
      
      setTimeout(() => {
        flyImg.remove();
        this.cartImpact(product.name);
      }, 650);
    },

    cartImpact: function(productName) {
      const cartBtns = document.querySelectorAll('.open-cart-btn');
      cartBtns.forEach(btn => {
        btn.classList.remove('cart-icon-bounce');
        void btn.offsetWidth; // Trigger reflow for clean re-animation
        btn.classList.add('cart-icon-bounce');
      });
      
      // Ensure badges are 100% updated with accurate state quantity
      updateBadges();
      
      // Pulse all cart count badges
      document.querySelectorAll('.cart-count').forEach(badge => {
        badge.classList.remove('cart-badge-pulse');
        void badge.offsetWidth;
        badge.classList.add('cart-badge-pulse');
      });
      
      // Trigger Toast notification
      this.showToast(productName);
      
      setTimeout(() => {
        cartBtns.forEach(btn => btn.classList.remove('cart-icon-bounce'));
        document.querySelectorAll('.cart-count').forEach(badge => badge.classList.remove('cart-badge-pulse'));
      }, 800);
    },

    showToast: function(productName) {
      const toast = document.getElementById('cart-celebration-toast');
      if (!toast) return;
      
      const titleEl = toast.querySelector('.toast-title');
      const subEl = toast.querySelector('.toast-subtitle');
      const progressBar = toast.querySelector('.toast-progress-bar');
      
      if (titleEl) titleEl.textContent = 'Sweet Choice!';
      if (subEl) subEl.textContent = (productName || 'Product') + ' added to cart';
      
      toast.className = 'toast-hidden';
      if (progressBar) progressBar.classList.remove('toast-progress-shrink');
      
      requestAnimationFrame(() => {
        toast.className = 'toast-show';
        if (progressBar) progressBar.classList.add('toast-progress-shrink');
      });
      
      if (this.toastTimeout) clearTimeout(this.toastTimeout);
      this.toastTimeout = setTimeout(() => {
        toast.className = 'toast-hidden';
      }, 2800);
      
      toast.onclick = () => {
        clearTimeout(this.toastTimeout);
        toast.className = 'toast-hidden';
        openCart(); // Open drawer if user taps the toast
      };
    }
  };

  /* ==========================================================================
     Live Social Proof Recent Order Toasts (Bangalore)
     ========================================================================== */
  const initSocialProofToasts = () => {
    const toastEl = document.getElementById('socialProofToast');
    if (!toastEl) return;

    const recentOrders = [
      { buyer: 'Rajesh K.', area: 'Rajajinagar, Bangalore', item: '1kg Pure Raw Honey', time: '9m ago', img: 'assets/raw_honey.jpg' },
      { buyer: 'Priya M.', area: 'Indiranagar, Bangalore', item: '500g Pure Raw Honey', time: '18m ago', img: 'assets/raw_honey.jpg' },
      { buyer: 'Ananya S.', area: 'Koramangala, Bangalore', item: 'Dry Fruits Honey (500g)', time: '27m ago', img: 'assets/dry_fruits_honey_details.jpg' },
      { buyer: 'Deepak V.', area: 'Whitefield, Bangalore', item: '1kg Pure Raw Honey', time: '38m ago', img: 'assets/raw_honey.jpg' },
      { buyer: 'Suresh B.', area: 'Vijayanagar, Bangalore', item: '2x Pure Raw Honey (500g)', time: '49m ago', img: 'assets/raw_honey.jpg' },
      { buyer: 'Lakshmi Rao', area: 'Malleshwaram, Bangalore', item: '1kg Pure Raw Honey', time: '1h ago', img: 'assets/raw_honey.jpg' },
      { buyer: 'Venkatesh P.', area: 'Jayanagar, Bangalore', item: 'Pure Raw Honey (500g)', time: '1h ago', img: 'assets/raw_honey.jpg' },
      { buyer: 'Dr. Ramesh', area: 'HSR Layout, Bangalore', item: 'Dry Fruits Honey (250g)', time: '2h ago', img: 'assets/dry_fruits_honey_details.jpg' }
    ];

    let currentIndex = 0;
    let toastTimeout = null;
    let cycleInterval = null;
    let isDismissed = false;
    let isPaused = false;
    let isUserTouching = false;

    window.addEventListener('touchstart', () => { isUserTouching = true; }, { passive: true });
    window.addEventListener('touchend', () => { setTimeout(() => { isUserTouching = false; }, 1000); }, { passive: true });

    if (sessionStorage.getItem('kamadhenu_social_proof_dismissed') === 'true') {
      return;
    }

    const showToast = () => {
      if (isDismissed || isPaused || document.hidden) return;

      const cartDrawer = document.getElementById('cartDrawer');
      const ordersDrawer = document.getElementById('ordersDrawer');
      const checkoutModal = document.getElementById('checkoutModal');
      const adModal = document.getElementById('bulkPromoModal');

      const isCartOpen = cartDrawer && cartDrawer.classList.contains('active');
      const isOrdersOpen = ordersDrawer && ordersDrawer.classList.contains('active');
      const isCheckoutOpen = checkoutModal && checkoutModal.classList.contains('active');
      const isAdOpen = adModal && adModal.classList.contains('active');
      const isMobile = window.innerWidth <= 768;
      const hasCartItems = cart && cart.length > 0;

      if (isCartOpen || isOrdersOpen || isCheckoutOpen || isAdOpen || (isMobile && (hasCartItems || isUserTouching))) {
        return;
      }

      const order = recentOrders[currentIndex];
      currentIndex = (currentIndex + 1) % recentOrders.length;

      toastEl.style.display = 'flex';
      toastEl.innerHTML = `
        <img src="${escapeHtml(sanitizeUrl(order.img) || order.img)}" alt="${escapeHtml(order.item)}" class="social-proof-img" />
        <div class="social-proof-content">
          <div class="social-proof-buyer">${escapeHtml(order.buyer)} <span style="font-weight:400; color:#666; font-size:0.75rem;">• ${escapeHtml(order.area)}</span></div>
          <div class="social-proof-action">Ordered <strong>${escapeHtml(order.item)}</strong></div>
          <div class="social-proof-meta">
            <span>${escapeHtml(order.time)}</span>
            <span>•</span>
            <span class="social-proof-badge">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              Verified Buyer
            </span>
          </div>
        </div>
        <button type="button" class="social-proof-close" aria-label="Dismiss notification">×</button>
      `;

      requestAnimationFrame(() => {
        toastEl.classList.add('visible');
      });

      const closeBtn = toastEl.querySelector('.social-proof-close');
      if (closeBtn) {
        closeBtn.onclick = (e) => {
          e.stopPropagation();
          hideToast();
          isDismissed = true;
          sessionStorage.setItem('kamadhenu_social_proof_dismissed', 'true');
          if (cycleInterval) clearInterval(cycleInterval);
        };
      }

      if (toastTimeout) clearTimeout(toastTimeout);
      toastTimeout = setTimeout(() => {
        if (!isPaused) {
          hideToast();
        }
      }, 5500);
    };

    const hideToast = () => {
      toastEl.classList.remove('visible');
      setTimeout(() => {
        if (!toastEl.classList.contains('visible')) {
          toastEl.style.display = 'none';
        }
      }, 400);
    };

    toastEl.addEventListener('mouseenter', () => {
      isPaused = true;
    });

    toastEl.addEventListener('mouseleave', () => {
      isPaused = false;
      if (toastTimeout) clearTimeout(toastTimeout);
      toastTimeout = setTimeout(hideToast, 2500);
    });

    setTimeout(() => {
      showToast();
      cycleInterval = setInterval(showToast, 32000);
    }, 6000);
  };

  /* ==========================================================================
     App Initialization
     ========================================================================== */
  const initApp = () => {
    updateBadges();
    renderProductCards();
    renderCart();
    initializeTestimonials();
    window.addEventListener('khf:season-change', () => {
      renderProductCards();
      renderCart();
      renderCheckoutSummary();
      updateMobileFloatingCart();
      if (checkoutModalOverlay?.classList.contains('active')) {
        showCheckoutError('The seasonal offer changed. Please review your updated total.');
      }
    });
    initializeUpcomingGallery();
    checkCustomerSession();
    syncRealtimeStock();
    initSocialProofToasts();
    // Consume a shopper's explicit basket choice exactly once. Shared URLs never add items.
    const premiumParams = new URLSearchParams(window.location.search);
    if (premiumParams.get('premiumAccount') === '1') {
      premiumParams.delete('premiumAccount');
      history.replaceState(null, '', window.location.pathname + (premiumParams.size ? '?' + premiumParams : '') + window.location.hash);
      openOrders();
    }
    if (premiumParams.get('premiumBasket') === '1') {
      premiumParams.delete('premiumBasket');
      history.replaceState(null, '', window.location.pathname + (premiumParams.size ? '?' + premiumParams : '') + window.location.hash);
      let intent = null;
      try {
        const stored = sessionStorage.getItem('khf_premium_basket');
        sessionStorage.removeItem('khf_premium_basket');
        intent = JSON.parse(stored || 'null');
      } catch {}
      if (intent && Number.isFinite(intent.createdAt) && Date.now() - intent.createdAt >= 0 && Date.now() - intent.createdAt < 120000 && Array.isArray(intent.items) && intent.items.length > 0 && intent.items.length <= 12) {
        const lines = intent.items;
        const valid = lines.every(line => line && typeof line.id === 'string' && Object.prototype.hasOwnProperty.call(productDatabase, line.id) && typeof line.size === 'string' && Number.isFinite(productDatabase[line.id].prices[line.size]) && Number.isSafeInteger(line.qty) && line.qty >= 1 && line.qty <= 12);
        if (valid) {
          fetch('/api/premium?view=stock', { cache: 'no-store' }).then(res => {
            if (!res.ok) throw new Error('Inventory unavailable');
            return res.json();
          }).then(data => {
            if (!data.success || !Array.isArray(data.available) || !lines.every(line => data.available.includes(line.id + '-' + line.size))) {
              showToast('Some selected honey is unavailable. Please review the shop.', 'error');
              return;
            }
            lines.forEach(line => { productDatabase[line.id].stockStatus = 'IN_STOCK'; addItemToCart(line.id, line.size, line.qty, false); });
            const first = lines[0];
            if (lines.length > 1 || !playFestiveCartScene({ ...productDatabase[first.id], size: first.size }, openCart)) openCart();
          }).catch(() => showToast('Unable to check stock. Please add your jars from the shop.', 'error'));
        }
      }
    }

    // Deep-link scroll handling for shared products (e.g. #product-p1, #products, #our-honey)
    const handleDeepLinkHash = () => {
      const hash = window.location.hash;
      if (!hash) return;

      let targetEl = null;
      if (hash === '#our-honey' || hash === '#products') {
        targetEl = document.getElementById('products');
      } else {
        try {
          targetEl = document.querySelector(hash);
        } catch {
          targetEl = null;
        }
      }

      if (targetEl) {
        setTimeout(() => {
          if (location.hash !== hash) return;
          const card = targetEl.matches('.product-card,.upcoming-card');
          const fits = targetEl.offsetHeight < innerHeight - (header?.offsetHeight || 0) - 80;
          targetEl.scrollIntoView({
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            block: card && fits ? 'center' : 'start',
          });
          if (targetEl.classList.contains('product-card') || targetEl.classList.contains('upcoming-card')) {
            targetEl.style.transition = 'box-shadow 0.6s ease, border-color 0.6s ease';
            targetEl.style.boxShadow = '0 0 0 3px var(--primary-gold), 0 20px 40px rgba(216,166,79,0.35)';
            targetEl.style.borderColor = 'var(--primary-gold)';
            setTimeout(() => {
              targetEl.style.boxShadow = '';
              targetEl.style.borderColor = '';
            }, 3500);
          }
        }, 350);
      }
    };

    handleDeepLinkHash();
    window.addEventListener('hashchange', handleDeepLinkHash);

    // Refresh visible catalogue prices and stock every 15 seconds
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncRealtimeStock();
      }
    }, 15000);

    // Sync immediately when customer refocuses the browser
    window.addEventListener('focus', () => {
      syncRealtimeStock(true);
    });

    // Disable heavy 3D tilt and continuous particle loops on mobile for 60fps smooth scrolling
    if (window.innerWidth > 768) {
      if (typeof initUpcomingParticles === 'function') initUpcomingParticles();
      if (typeof initUpcoming3DTilt === 'function') initUpcoming3DTilt();
      if (typeof initUpcomingEntrance === 'function') initUpcomingEntrance();

      setTimeout(() => { if (typeof addTiltEffect === 'function') addTiltEffect(); }, 800);
      setTimeout(() => { if (typeof addDynamicLighting === 'function') addDynamicLighting(); }, 850);
    }

    // Auto-pause marquee animation whenever scrolled offscreen to save compositor GPU/battery
    const launchMarquee = document.querySelector('.announcement-marquee-wrapper.heavy-premium-launch');
    if (launchMarquee && 'IntersectionObserver' in window) {
      const marqueeObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          launchMarquee.classList.toggle('marquee-paused', !entry.isIntersecting);
        });
      }, { threshold: 0.01 });
      marqueeObserver.observe(launchMarquee);
    }

    // Trigger scroll reveal on desktop; mark visible immediately on mobile without observer overhead
    if (window.innerWidth > 768 && typeof triggerScrollReveal === 'function') {
      triggerScrollReveal();
      setTimeout(() => {
        if (typeof triggerScrollReveal === 'function') triggerScrollReveal();
        document.querySelectorAll('.reveal:not(.active)').forEach(el => el.classList.add('active'));
      }, 400);
    } else {
      document.querySelectorAll('.reveal:not(.active)').forEach(el => el.classList.add('active'));
    }
  };

  // ============================================================================
  // Secret Honey Treasure Card (5% OFF - KHF-OFF)
  // ============================================================================
  const initSecretHoneyTreasure = () => {
    const card = document.getElementById('secretTreasureCard');
    const heroMedia = document.getElementById('heroTreasureMedia');
    const front = document.getElementById('treasureCardFront');
    const back = document.getElementById('treasureCardBack');
    const flipBackBtn = document.getElementById('treasureFlipBackBtn');
    const copyBtn = document.getElementById('copyTreasureCodeBtn');
    const applyBtn = document.getElementById('applyTreasureCodeBtn');
    const scratchStage = document.getElementById('treasureScratchStage');
    const scratchCanvas = document.getElementById('treasureScratchCanvas');
    const particleLayer = document.getElementById('treasureParticleLayer');
    const celebrationLayer = document.getElementById('treasureCelebrationLayer');
    const quickRevealBtn = document.getElementById('treasureQuickRevealBtn');
    const statusPill = document.getElementById('treasureStatusPill');
    if (!card || !front || !back) return;

    let isScratched = false;
    let isDrawing = false;
    let lastPos = null;
    let lastParticleTs = 0;

    const launchCardCelebrationBlast = () => {
      if (!celebrationLayer) return;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      const paperColors = ['#f5b82e', '#ffe28a', '#d88b1a', '#fff6dc', '#e67e22', '#27ae60', '#c0392b'];
      const petals = ['✿', '❀', '🌸', '🌼', '✨'];
      const total = window.innerWidth <= 680 ? 18 : 34;

      for (let i = 0; i < total; i++) {
        const piece = document.createElement('span');
        const isPetal = i % 3 === 0;
        const angle = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.35;
        const radius = 85 + Math.random() * 145;
        const tx = Math.round(Math.cos(angle) * radius);
        const ty = Math.round(Math.sin(angle) * radius - 35);
        const txEnd = tx + Math.round((Math.random() - 0.5) * 40);
        const tyEnd = ty + 75 + Math.round(Math.random() * 65);
        const rot = Math.round((Math.random() - 0.5) * 320);
        const rotEnd = rot + Math.round((Math.random() - 0.5) * 260);
        const dur = (1.15 + Math.random() * 0.65).toFixed(2) + 's';
        const delay = Math.round(Math.random() * 110) + 'ms';

        if (isPetal) {
          piece.className = 'treasure-blast-piece treasure-blast-piece--petal';
          piece.textContent = petals[i % petals.length];
          piece.style.setProperty('--size', `${14 + Math.round(Math.random() * 8)}px`);
        } else {
          piece.className = 'treasure-blast-piece treasure-blast-piece--paper';
          piece.style.setProperty('--w', `${7 + Math.round(Math.random() * 5)}px`);
          piece.style.setProperty('--h', `${10 + Math.round(Math.random() * 7)}px`);
          piece.style.setProperty('--bg', paperColors[i % paperColors.length]);
        }

        piece.style.setProperty('--tx', `${tx}px`);
        piece.style.setProperty('--ty', `${ty}px`);
        piece.style.setProperty('--tx-end', `${txEnd}px`);
        piece.style.setProperty('--ty-end', `${tyEnd}px`);
        piece.style.setProperty('--rot', `${rot}deg`);
        piece.style.setProperty('--rot-end', `${rotEnd}deg`);
        piece.style.setProperty('--dur', dur);
        piece.style.setProperty('--delay', delay);

        celebrationLayer.appendChild(piece);
        setTimeout(() => piece.remove(), 2100);
      }
    };

    const spawnScratchDust = (x, y, count = 2) => {
      if (!particleLayer) return;
      for (let i = 0; i < count; i++) {
        const dot = document.createElement('span');
        dot.className = 'treasure-spark-dot';
        const angle = Math.random() * Math.PI * 2;
        const dist = 12 + Math.random() * 24;
        dot.style.left = `${x}px`;
        dot.style.top = `${y}px`;
        dot.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
        dot.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist - 8)}px`);
        particleLayer.appendChild(dot);
        setTimeout(() => dot.remove(), 680);
      }
    };

    const completeScratchReveal = () => {
      if (isScratched) return;
      isScratched = true;
      isDrawing = false;
      if (scratchStage) scratchStage.classList.add('is-revealed');
      if (statusPill) statusPill.textContent = 'Treasure Unlocked ✓';
      if (scratchStage) {
        const w = scratchStage.clientWidth || 320;
        const h = scratchStage.clientHeight || 220;
        for (let i = 0; i < 14; i++) {
          spawnScratchDust(Math.random() * w, Math.random() * h, 1);
        }
      }
      launchCardCelebrationBlast();
      if (window.KamadhenuSound) window.KamadhenuSound.play('treasure');
      showToast('Secret Honey Treasure unlocked! Code KHF-OFF gives 5% OFF on Pure Raw Honey & Dry Fruits Honey.', 'success');
    };

    const drawGoldFoil = () => {
      if (!scratchCanvas || !scratchStage || isScratched) return;
      const w = scratchStage.clientWidth || 360;
      const h = scratchStage.clientHeight || 230;
      if (w < 20 || h < 20) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      scratchCanvas.width = Math.floor(w * dpr);
      scratchCanvas.height = Math.floor(h * dpr);
      const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';

      // Rich metallic honey-gold foil base
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#f3d078');
      grad.addColorStop(0.35, '#d8a64f');
      grad.addColorStop(0.68, '#f7dd94');
      grad.addColorStop(1, '#b67818');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle honeycomb lattice on foil
      ctx.strokeStyle = 'rgba(120, 74, 10, 0.22)';
      ctx.lineWidth = 1.1;
      const r = 16;
      const dx = r * 1.5;
      const dy = r * Math.sqrt(3);
      for (let col = -1; col * dx < w + r; col++) {
        for (let row = -1; row * dy < h + r; row++) {
          const cx = col * dx;
          const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
          ctx.beginPath();
          for (let s = 0; s < 6; s++) {
            const a = (Math.PI / 3) * s;
            const px = cx + r * Math.cos(a);
            const py = cy + r * Math.sin(a);
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }

      // Embossed center prompt
      ctx.fillStyle = 'rgba(62, 37, 6, 0.88)';
      ctx.textAlign = 'center';
      ctx.font = '700 18px Georgia, serif';
      ctx.fillText('✦ SCRATCH TO REVEAL ✦', w / 2, h / 2 - 8);
      ctx.font = '600 13px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(62, 37, 6, 0.78)';
      ctx.fillText('Rub here with finger or mouse to unlock your 5% OFF', w / 2, h / 2 + 18);
    };

    const getCanvasPos = (e) => {
      const rect = scratchCanvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    };

    const scratchAt = (pos) => {
      if (!scratchCanvas || isScratched) return;
      const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 40;
      ctx.beginPath();
      if (lastPos) {
        ctx.moveTo(lastPos.x, lastPos.y);
        ctx.lineTo(pos.x, pos.y);
      } else {
        ctx.arc(pos.x, pos.y, 20, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.restore();
      lastPos = pos;

      const now = Date.now();
      if (now - lastParticleTs > 45) {
        lastParticleTs = now;
        spawnScratchDust(pos.x, pos.y, 2);
        if (window.KamadhenuSound) window.KamadhenuSound.play('scratch');
      }
    };

    let lastProgressCheckTs = 0;
    const checkScratchProgress = (force = false) => {
      if (!scratchCanvas || isScratched) return;
      const now = Date.now();
      if (!force && now - lastProgressCheckTs < 90) return;
      lastProgressCheckTs = now;

      const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      try {
        const { width, height } = scratchCanvas;
        const data = ctx.getImageData(0, 0, width, height).data;
        let cleared = 0;
        let total = 0;
        const step = 32; // fast alpha sampling
        for (let i = 3; i < data.length; i += 4 * step) {
          total++;
          if (data[i] < 128) cleared++;
        }
        if (total > 0 && cleared / total >= 0.06) {
          completeScratchReveal();
        }
      } catch (err) {}
    };

    if (scratchCanvas) {
      scratchCanvas.addEventListener('pointerdown', (e) => {
        if (isScratched) return;
        isDrawing = true;
        lastPos = null;
        try { scratchCanvas.setPointerCapture(e.pointerId); } catch (err) {}
        scratchAt(getCanvasPos(e));
        checkScratchProgress();
      });
      scratchCanvas.addEventListener('pointermove', (e) => {
        if (!isDrawing || isScratched) return;
        scratchAt(getCanvasPos(e));
        checkScratchProgress();
      });
      const finishStroke = () => {
        if (!isDrawing) return;
        isDrawing = false;
        lastPos = null;
        checkScratchProgress(true);
      };
      scratchCanvas.addEventListener('pointerup', finishStroke);
      scratchCanvas.addEventListener('pointercancel', finishStroke);
    }

    if (quickRevealBtn) {
      quickRevealBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        completeScratchReveal();
      });
    }

    const setFlipped = (flipped) => {
      if (window.KamadhenuSound) window.KamadhenuSound.play('flip');
      card.classList.toggle('is-flipped', flipped);
      if (heroMedia) {
        heroMedia.classList.toggle('is-treasure-flipped', flipped);
      }
      card.setAttribute('data-flipped', flipped ? 'true' : 'false');
      front.setAttribute('aria-expanded', flipped ? 'true' : 'false');
      front.setAttribute('aria-hidden', flipped ? 'true' : 'false');
      back.setAttribute('aria-hidden', flipped ? 'false' : 'true');
      if (flipped && !isScratched) {
        requestAnimationFrame(() => drawGoldFoil());
      }
    };

    window.addEventListener('resize', () => {
      if (card.classList.contains('is-flipped') && !isScratched) {
        drawGoldFoil();
      }
    });

    front.addEventListener('click', () => setFlipped(true));
    front.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setFlipped(true);
      }
    });

    // Clicking anywhere on the backside (outside interactive areas) flips back
    back.addEventListener('click', (e) => {
      if (e.target && e.target.closest('button, .treasure-code-box, .treasure-scratch-stage')) return;
      setFlipped(false);
    });

    if (flipBackBtn) {
      flipBackBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setFlipped(false);
        front.focus();
      });
    }

    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const code = 'KHF-OFF';
        let copied = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(code);
            copied = true;
          }
        } catch (err) {
          copied = false;
        }
        if (!copied) {
          const tempInput = document.createElement('input');
          tempInput.value = code;
          tempInput.setAttribute('readonly', '');
          tempInput.style.position = 'fixed';
          tempInput.style.opacity = '0';
          document.body.appendChild(tempInput);
          tempInput.select();
          try { copied = document.execCommand('copy'); } catch (e) { copied = false; }
          tempInput.remove();
        }
        copyBtn.textContent = copied ? 'Copied! ✓' : 'Code: KHF-OFF';
        if (window.KamadhenuSound) window.KamadhenuSound.play('copy');
        showToast('Code KHF-OFF copied! Valid for 5% OFF on Pure Raw Honey & Dry Fruits Honey.', 'success');
        setTimeout(() => {
          copyBtn.textContent = 'Copy Code';
        }, 2200);
      });
    }

    if (applyBtn) {
      const selectOneKgProductVariants = () => {
        ['p1', 'p2'].forEach((pid) => {
          const cardEl = document.querySelector(`.product-card[data-product="${pid}"]`);
          if (!cardEl) return;
          const oneKgBtn = cardEl.querySelector('.size-pill[data-size="1kg"], .weight-btn[data-size="1kg"], button[data-size="1kg"]');
          if (oneKgBtn) oneKgBtn.click();
        });
      };

      applyBtn.addEventListener('click', () => {
        const code = 'KHF-OFF';
        if (couponInput) {
          couponInput.value = code;
        }

        if (cart.length === 0) {
          selectOneKgProductVariants();
          currentCoupon = code;
          if (typeof saveCheckoutDraft === 'function') saveCheckoutDraft();
          if (couponFeedback) {
            couponFeedback.textContent = 'Coupon "KHF-OFF" saved! Add 1 kg of Pure Raw Honey or Dry Fruits Honey to get 5% OFF.';
            couponFeedback.className = 'coupon-feedback success';
          }
          if (window.KamadhenuSound) window.KamadhenuSound.play('coupon');
          showToast('Minimum 1 kg required for KHF-OFF! Add 1 kg Pure Raw Honey or Dry Fruits Honey for 5% OFF.', 'success');
          const productsSec = document.getElementById('products');
          if (productsSec) {
            productsSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          return;
        }

        const check = calculateCouponDiscount(cart, code);
        if (check.ineligibleOnly) {
          selectOneKgProductVariants();
          if (couponFeedback) {
            couponFeedback.textContent = 'Coupon "KHF-OFF" is only valid on Pure Raw Honey and Dry Fruits Honey (Min. 1 kg).';
            couponFeedback.className = 'coupon-feedback error';
          }
          showToast('KHF-OFF applies only to 1 kg Pure Raw Honey & Dry Fruits Honey.', 'error');
          const productsSec = document.getElementById('products');
          if (productsSec) {
            productsSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          return;
        }

        if (check.belowMinWeight) {
          selectOneKgProductVariants();
          if (couponFeedback) {
            couponFeedback.textContent = `Coupon "KHF-OFF" requires a minimum purchase of 1 kg of Pure Raw Honey or Dry Fruits Honey (currently ${check.eligibleWeightKg} kg).`;
            couponFeedback.className = 'coupon-feedback error';
          }
          showToast(`Minimum 1 kg required for KHF-OFF (currently ${check.eligibleWeightKg} kg). Select 1 kg jar below!`, 'error');
          const productsSec = document.getElementById('products');
          if (productsSec) {
            productsSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          return;
        }

        if (applyCouponBtn) {
          applyCouponBtn.click();
        }
        if (typeof openCart === 'function') {
          openCart();
        }
        showToast(`5% OFF applied (-₹${check.discount} on eligible 1 kg+ honey)!`, 'success');
      });
    }
  };

  initSecretHoneyTreasure();
  initApp();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initKamadhenuApp);
  } else {
    initKamadhenuApp();
  }

  window.addEventListener('pageshow', (event) => {
    document.body.classList.add('loaded');
    const checkoutOverlay = document.getElementById('checkoutModalOverlay');
    const isCheckoutActive = checkoutOverlay && checkoutOverlay.classList.contains('active');
    if (!isCheckoutActive) {
      document.documentElement.classList.remove('overflow-hidden');
      document.body.classList.remove('overflow-hidden');
      document.body.style.overflow = '';
    }
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('active'));
  });
}
