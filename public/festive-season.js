/* Temporary visual campaign. No cart mutation, network requests or payments. */
(() => {
  const root = document.documentElement;
  const active = () => {
    const now = Date.now();
    return now >= Date.parse(root.dataset.festiveStart || '') && now < Date.parse(root.dataset.festiveEnd || '');
  };
  const publicPage = () => !/^\/(admin|api)(\/|$)/.test(location.pathname);
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let finishScene;
  let expirationTimer;
  function install() {
    if (!active() || !publicPage()) {
      delete root.dataset.festiveActive;
      document.querySelectorAll('.khf-festive-snow,.khf-festive-banner,.khf-festive-cart-note').forEach(el => el.remove());
      if (finishScene) finishScene();
      return;
    }
    root.dataset.festiveActive = 'true';
    if (!document.querySelector('.khf-festive-snow') && !reduce()) {
      const snow = document.createElement('div');
      snow.className = 'khf-festive-snow';
      snow.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 24; i++) {
        const flake = document.createElement('i');
        flake.style.setProperty('--x', ((i * 31 + 7) % 100) + '%');
        flake.style.setProperty('--size', (2 + (i % 4)) + 'px');
        flake.style.setProperty('--period', (9 + (i % 6)) + 's');
        flake.style.setProperty('--delay', '-' + ((i * 2.1) % 13) + 's');
        snow.append(flake);
      }
      document.body.append(snow);
    }
    if (!document.querySelector('.khf-festive-banner')) {
      const banner = document.createElement('aside');
      banner.className = 'khf-festive-banner';
      banner.setAttribute('aria-label', 'Christmas and New Year offer');
      const hero = document.querySelector('#home .hero-content');
      banner.innerHTML = '<span class="khf-festive-star" aria-hidden="true">✦</span><div><strong>Christmas &amp; New Year</strong><span>10% off all products · through 3 Jan</span></div><a href="/?coupon=FESTIVE10#products">Shop offer <span aria-hidden="true">↗</span></a>';
      if (hero) {
        banner.querySelector('a').href = '#products';
        const origin = hero.querySelector('.editorial-origin');
        if (origin) origin.after(banner); else hero.prepend(banner);
      } else document.body.prepend(banner);
    }
    const drawer = document.querySelector('#cartDrawer .cart-header');
    if (drawer && !document.querySelector('.khf-festive-cart-note')) {
      const note = document.createElement('div');
      note.className = 'khf-festive-cart-note';
      note.innerHTML = '<span aria-hidden="true">✦</span><div><strong>Festive savings</strong><small>10% off product subtotal with FESTIVE10. One coupon per order.</small></div>';
      drawer.after(note);
    }
    clearTimeout(expirationTimer);
    expirationTimer = setTimeout(install, Math.max(1000, Math.min(2147483647, Date.parse(root.dataset.festiveEnd) - Date.now() + 50)));
  }

  function collect(product, onComplete) {
    if (!active() || !publicPage() || reduce() || !product || typeof onComplete !== 'function' || document.visibilityState === 'hidden') return false;
    if (finishScene) finishScene();
    const scene = document.createElement('div');
    scene.className = 'khf-festive-scene';
    // A short 3D CSS diorama: Santa rides in, the real item photo enters
    // the gift sack, and the sleigh rides away. The cart is already saved.
    scene.innerHTML = '<div class="khf-festive-stage"><div class="khf-stage-stars" aria-hidden="true">✧　　✦　　　✧</div><div class="khf-festive-sleigh" aria-hidden="true"><div class="khf-deer"><i></i><b></b><em></em><span></span></div><div class="khf-sleigh-rope"></div><div class="khf-sleigh-base"><i></i></div><div class="khf-santa"><span class="khf-santa-hat"></span><span class="khf-santa-face"><i></i><b></b></span><span class="khf-santa-body"><i></i></span><span class="khf-santa-arm"></span></div><div class="khf-sack"><i></i></div></div><div class="khf-festive-package" aria-hidden="true"><img alt=""><span>✦</span></div><div class="khf-scene-caption" role="status"><strong>Santa is packing your honey!</strong><span></span></div><button type="button" class="khf-skip-festive">View cart now →</button></div>';
    const itemImage = scene.querySelector('img');
    try {
      const url = new URL(product.image, location.origin);
      if (url.origin === location.origin) itemImage.src = url.href;
      else itemImage.remove();
    } catch { itemImage.remove(); }
    itemImage?.addEventListener('error', () => itemImage.remove(), { once: true });
    scene.querySelector('.khf-scene-caption span').textContent = String(product.name || 'Your farm honey') + ' added to your cart.';
    let finished = false;
    let timer;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      scene.remove();
      finishScene = undefined;
      onComplete();
    };
    finishScene = finish;
    scene.querySelector('button').addEventListener('click', finish);
    document.body.append(scene);
    timer = setTimeout(finish, 1750);
    return true;
  }
  window.KHFFestive = { collect };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();
  window.addEventListener('pageshow', install);
  window.addEventListener('popstate', install);
})();
