/* Link each dynamically-rendered shop card to the matching size's genuine reviews. */
(() => {
  const grid = document.getElementById('productGrid');
  if (!grid) return;
  const slugs = { p1: 'pure-raw-honey', p2: 'dry-fruits-honey', p3: 'bee-crafted-honeycomb-jar', p4: 'raw-honeycomb' };
  function syncCard(card) {
    const slug = slugs[card.dataset.productId];
    const size = card.querySelector('.weight-pill.active')?.dataset.size;
    if (!slug || !/^(250g|500g|1kg)$/.test(size || '')) return;
    let link = card.querySelector('.khf-product-review-link');
    if (!link) {
      const info = card.querySelector('.product-info');
      const title = info?.querySelector('.product-title');
      if (!title) return;
      link = document.createElement('a');
      link.className = 'khf-product-review-link';
      link.textContent = 'Customer reviews';
      link.style.cssText = 'display:inline-flex;align-items:center;gap:5px;color:#805b18;font-size:13px;font-weight:600;text-decoration:underline;text-underline-offset:3px;min-height:32px;';
      title.insertAdjacentElement('afterend', link);
    }
    link.href = '/products/' + slug + '/' + size + '#product-reviews';
  }
  function syncGrid() { grid.querySelectorAll('.product-card').forEach(syncCard); }
  syncGrid();
  new MutationObserver(syncGrid).observe(grid, { childList: true });
  grid.addEventListener('click', event => {
    const button = event.target instanceof Element && event.target.closest('.weight-pill');
    const card = button && button.closest('.product-card');
    if (card) queueMicrotask(() => syncCard(card));
  });
})();
