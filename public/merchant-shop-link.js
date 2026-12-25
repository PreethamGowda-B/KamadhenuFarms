/* Product-specific Shopping links use the existing cart and checkout, never create or pay an order on page load. */
(function () {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('merchantProduct');
  const size = params.get('merchantSize');
  if (!/^p[1-4]$/.test(id || '') || !/^(250g|500g|1kg)$/.test(size || '')) return;

  let intent = null;
  try {
    intent = JSON.parse(sessionStorage.getItem('khf_merchant_buy_intent') || 'null');
    sessionStorage.removeItem('khf_merchant_buy_intent');
  } catch {}
  const freshIntent = intent && intent.productId === id && intent.size === size
    && Number.isFinite(intent.createdAt) && Date.now() - intent.createdAt >= 0 && Date.now() - intent.createdAt < 120000;

  // Wait for the original script to populate the existing shop. Direct URL visits only preselect the variant.
  const startedAt = Date.now();
  const wait = setInterval(async () => {
    const card = document.getElementById('product-' + id);
    const pill = card && card.querySelector('button[data-size="' + size + '"]');
    if (!pill) {
      if (Date.now() - startedAt > 12000) clearInterval(wait);
      return;
    }
    clearInterval(wait);
    pill.click();
    if (!freshIntent) return;
    try {
      // Recheck availability before invoking the existing Buy Now handler.
      const response = await fetch('/api/products/inventory', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      const remote = data.success && data.inventory && data.inventory[id];
      const buy = card.querySelector('.buy-now-trigger');
      if (remote && remote.stockStatus === 'IN_STOCK' && buy && !buy.disabled) buy.click();
    } catch { /* Leave the shopper on the selected product if stock cannot be checked. */ }
  }, 100);
})();
