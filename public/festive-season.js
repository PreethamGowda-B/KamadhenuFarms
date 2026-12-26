// Storefront presentation only. The cart is saved before collect() runs.
(() => {
  const root = document.documentElement;
  const { festiveCode, festiveStart, festiveEnd, festivePercent } = root.dataset;
  if (!festiveCode || /^\/(admin|api|sales)(\/|$)/.test(location.pathname)) return;
  const start = Date.parse(festiveStart);
  const end = Date.parse(festiveEnd);
  const active = () => Date.now() >= start && Date.now() < end;
  const until = new Intl.DateTimeFormat('en-IN', {
    month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata'
  }).format(end - 1);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let timer;
  let finishScene;
  let previous = active();
  let audioCtx;
  let audioTimers = [];
  const labels = new Map();

  function clearAudioTimers() {
    audioTimers.forEach(id => clearTimeout(id));
    audioTimers = [];
  }

  function playTone(ctx, freq, startOffset, duration, vol, type = 'sine') {
    const t0 = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  // Synthesized sleigh bells + warm holiday chime (zero-asset Web Audio, safe on mobile).
  function playFestiveBells() {
    try {
      clearAudioTimers();
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

      // Arrival sleigh-bell jingle (plays immediately inside the tap gesture)
      [
        [1318.51, 0, 0.16, 0.045],
        [1975.53, 0.02, 0.14, 0.03],
        [1318.51, 0.13, 0.16, 0.045],
        [1975.53, 0.15, 0.14, 0.03],
        [1567.98, 0.27, 0.24, 0.05],
        [2349.32, 0.29, 0.22, 0.032],
      ].forEach(([f, o, d, v]) => playTone(audioCtx, f, o, d, v, 'triangle'));

      // Warm holiday arpeggio as Santa collects the honey jar
      audioTimers.push(setTimeout(() => {
        try {
          if (!audioCtx) return;
          [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
            playTone(audioCtx, f, idx * 0.07, 0.34, 0.055, 'sine');
          });
        } catch (_) {}
      }, 780));
    } catch (_) {}
  }

  function seasonalLabel(selector, text) {
    const el = document.querySelector(selector);
    if (!el || labels.has(el)) return;
    labels.set(el, el.textContent);
    el.textContent = text;
  }

  function insert(parent, className, content, position = 'afterbegin') {
    if (!parent || parent.querySelector('.' + className)) return;
    parent.insertAdjacentHTML(position, '<div data-seasonal class="' + className + '">' + content + '</div>');
  }

  function install() {
    clearTimeout(timer);
    const enabled = active();
    if (enabled) {
      root.dataset.festiveActive = 'true';
      const home = document.getElementById('home');
      if (home) {
        const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
        const star = icon('M12 1v22M2.5 6.5l19 11m0-11-19 11M9 3l3 3 3-3M9 21l3-3 3 3M3 10l4-1-1-4m12 0-1 4 4 1M3 14l4 1-1 4m12 0-1-4 4-1');
        const gift = icon('M3 8h18v4H3zM5 12v9h14v-9m-7-4v13M12 8C2 8 5 1 8 3q2 0 4 5zm0 0c10 0 7-7 4-5q-2 0-4 5z');
        const bee = icon('M12 7c-3-1-5 3-4 8q1 4 4 7 3-3 4-7c1-5-1-9-4-8ZM8 12q4 2 8 0M8 15q4 2 8 0M9 18q3 2 6 0M9 9C6 1 0 3 1 9q1 4 7 4M15 9c3-8 9-6 8 0q-1 4-7 4M11 7q0-4-2-5m4 5q0-4 2-5M7 13C0 16 5 21 8 16m9-3c7 3 2 8-1 3');
        insert(document.querySelector('#mainHeader'), 'winter-offer',
          `<a href="#products">${gift} <strong>${festivePercent}% off every jar</strong><span>·</span> Applied in your cart</a>`);
        insert(document.getElementById('headerLogo'), 'winter-bee', bee);
        insert(document.querySelector('.sticky-shop-btn .mobile-bar-icon-wrap'), 'winter-shop', gift);
        insert(document.querySelector('#checkoutSummaryToggle .toggle-summary-left'), 'winter-shop', gift);
        seasonalLabel('#checkoutModalOverlay .checkout-header h2', 'Secure checkout');
        seasonalLabel('#mainHeader .nav-menu a[href="/careers"]', 'Careers');
        insert(document.querySelector('#mainHeader .header-cta a[href^="tel:"]'), 'winter-call',
          icon('M6 3H3Q1 11 9 17q6 5 11 4l1-4-5-3-3 2q-4-2-6-6l2-3z'));
        insert(home, 'winter-hero', `
          <picture>
            <source media="(max-width: 539px), (max-width: 760px) and (min-height: 501px)" srcset="/assets/holiday-mobile.webp?v=3">
            <img src="/assets/holiday.webp?v=3" alt="Kamadhenu raw honey and dry fruits honey with a Christmas gift" fetchpriority="high">
          </picture>
          <div class="winter-copy">
            <p class="winter-eyebrow">${star} Christmas &amp; New Year</p>
            <h1>A season of<br><em>sweetness<svg aria-hidden="true" viewBox="0 0 370 30"><path d="M2 24Q140 0 339 16Q353 19 309 19Q143 8 2 24" fill="currentColor"/><path d="M350 0q1 14 15 15-14 1-15 15-1-14-15-15 14-1 15-15" fill="currentColor"/></svg></em></h1>
            <p class="winter-desc">Share pure, raw honey from our family farm.<br>Enjoy <strong>${festivePercent}% off</strong> every size through ${until}.</p>
            <div class="winter-links">
              <a href="#products">Shop honey ${icon('M2 12h19m-7-7 7 7-7 7')}</a>
              <a href="/experience?view=gift">${gift} Build a gift box</a>
            </div>
          </div>`);
        insert(document.querySelector('.premium-trust-bar'), 'winter-origin', [
          [bee, 'Direct from our hives'],
          [icon('M12 2C9 7 4.5 11 4.5 15a7.5 7.5 0 0 0 15 0c0-4-4.5-8-7.5-13zM8 15q0 3 3 4'), 'Raw & unheated'],
          [icon('M3 21 15 9M6 18C-1 7 11 6 21 3c0 10-3 20-15 15z'), 'No added sugar'],
          [icon('M12 22s8-8 8-13a8 8 0 1 0-16 0c0 5 8 13 8 13zM9 9a3 3 0 1 0 6 0 3 3 0 0 0-6 0'), 'Taverekere, Karnataka'],
        ].map(([symbol, label]) => `<span>${symbol}${label}</span>`).join(''));
        insert(document.querySelector('#products .products-header'), 'winter-ribbon',
          `<span>${bee}</span><h2>The holiday <em>collection</em></h2>`);
        insert(document.querySelector('#cartDrawer .cart-scroll-body'), 'winter-note',
          `${gift}<div><strong>${festivePercent}% holiday savings</strong><small>Another code will replace this offer.</small></div>`);
        insert(document.querySelector('.checkout-summary-card'), 'winter-check',
          `${gift} Holiday savings · ${festivePercent}% off`);
      } else {
        insert(document.body, 'winter-ribbon', `<a href="/#products">Christmas &amp; New Year · ${festivePercent}% off honey through ${until} →</a>`);
      }
      if (!motion.matches && !document.querySelector('.winter-snow')) {
        const snow = document.createElement('div');
        snow.className = 'winter-snow';
        snow.dataset.seasonal = '';
        snow.setAttribute('aria-hidden','true');
        for (let i = 0; i < (innerWidth < 760 ? 24 : 54); i++) {
          const flake = document.createElement('i');
          const depth = Math.random();
          flake.style.cssText = `left:${Math.random()*100}%; width:${1+depth*4}px; opacity:${.35+depth*.55}; animation-duration:${16-depth*10}s; animation-delay:-${Math.random()*16}s`;
          snow.append(flake);
        }
        document.body.append(snow);
      }
    } else {
      delete root.dataset.festiveActive;
      document.querySelectorAll('[data-seasonal]').forEach(el => el.remove());
      labels.forEach((text, el) => { el.textContent = text; });
      labels.clear();
      finishScene?.();
    }
    if (enabled !== previous) {
      previous = enabled;
      window.dispatchEvent(new Event('khf:season-change'));
    }
    const boundary = enabled ? end : start;
    if (boundary > Date.now()) timer = setTimeout(install, Math.min(2147483647, boundary - Date.now() + 50));
  }

  // The three photographed jars have different silhouettes in their square thumbnails.
  // Wrap each label around a cylinder. The comb tray stays rectangular.
  function packProduct(holder, id, url) {
    const crop = {
      p1: [.225, .08, .55, .83],
      p2: [.16, .01, .69, .94],
      p3: [.22, .09, .56, .82],
      p4: [.27, .13, .65, .72],
    }[id];
    const image = document.createElement('img');
    image.src = url;
    image.alt = '';
    holder.append(image);
    if (!crop) return;
    const [x, y, width, height] = crop;
    const shape = document.createElement('div');
    shape.className = 'winter-package';
    shape.style.width = 100 * width / height + '%';
    const faces = id === 'p4' ? 1 : 20;
    const step = 2 * Math.PI / faces;
    const faceWidth = faces === 1 ? 1 : Math.tan(step / 2);
    for (let i = 0; i < faces; i++) {
      const angle = (i + .5) * step;
      const face = document.createElement('b');
      const left = faces === 1 ? x : x + width * (1 + Math.sin(i * step)) / 2;
      const span = faces === 1 ? width : width * Math.abs(Math.cos(angle)) * Math.sin(step / 2);
      face.style.width = 100 * faceWidth + '%';
      if (faces === 1 || Math.cos(angle) > 0) {
        face.style.backgroundImage = 'url("' + url + '")';
        face.style.backgroundSize = 100 / span + '% ' + 100 / height + '%';
        face.style.backgroundPosition = 100 * left / (1 - span) + '% ' + 100 * y / (1 - height) + '%';
      }
      if (faces > 1) {
        face.style.transform = 'translateX(-50%) rotateY(' + angle + 'rad) translateZ(var(--radius)) scaleX(1.11)';
        face.style.boxShadow = 'inset 0 0 0 100px rgba(71,28,0,' + .29 * (1 - Math.cos(angle)) + ')';
      } else face.style.transform = 'translateX(-50%)';
      shape.append(face);
    }
    holder.append(shape);
    if (faces > 1) {
      shape.style.setProperty('--radius', shape.offsetWidth / 2 + 'px');
      shape.classList.add('round');
    }
    image.hidden = true;
  }

  function collect(product, onComplete) {
    if (!active() || motion.matches || document.hidden || !product || typeof onComplete !== 'function' || document.querySelector('.khf-consent-banner')) return false;
    const url = new URL(product.image, location.origin);
    if (url.origin !== location.origin) return false;
    finishScene?.();
    const scene = document.createElement('div');
    scene.className = 'winter-scene';
    scene.innerHTML = `
      <div class="winter-flight" aria-hidden="true">
        <div class="winter-team">
          <img class="winter-deer far" src="/assets/holiday-deer.webp" alt="">
          <img class="winter-deer" src="/assets/holiday-deer.webp" alt="">
          <img class="winter-santa" src="/assets/holiday-santa.webp" alt="">
          <img class="winter-sleigh" src="/assets/holiday-sleigh.webp" alt="">
          <div class="winter-jar"></div>
        </div>
      </div>
      <div class="winter-status"><span role="status"></span><button type="button">Skip to basket →</button></div>`;
    const jar = scene.querySelector('.winter-jar');
    scene.querySelector('[role=status]').textContent = product.name + ' · ' + product.size + ' added';
    const team = scene.querySelector('.winter-team');
    for (let i = 0; i < 28; i++) {
      const spark = document.createElement('i');
      spark.style.cssText = `left:${Math.random()*65}%;top:${15+Math.random()*75}%;animation-delay:${Math.random()*1.9}s`;
      team.append(spark);
    }
    const origin = product.source?.getBoundingClientRect();
    if (origin) {
      scene.style.setProperty('--from-x', origin.x + origin.width/2 - innerWidth/2 + 'px');
      scene.style.setProperty('--from-y', Math.max(0, origin.y + origin.height/2) - innerHeight*.43 + 'px');
    }
    const lastFocus = document.activeElement;
    let timeout;
    function finish() {
      if (finishScene !== finish) return;
      finishScene = null;
      clearTimeout(timeout);
      clearAudioTimers();
      document.removeEventListener('keydown', escape);
      scene.remove();
      lastFocus?.focus({ preventScroll: true });
      onComplete();
    }
    function escape(event) {
      if (event.key === 'Escape') finish();
    }
    finishScene = finish;
    document.addEventListener('keydown', escape);
    const skip = scene.querySelector('button');
    skip.onclick = finish;
    scene.addEventListener('error', finish, true);
    document.body.append(scene);
    playFestiveBells();
    timeout = setTimeout(finish, 2700);
    packProduct(jar, product.id, url.href);
    skip.focus({ preventScroll: true });
    return true;
  }

  window.KHFFestive = { collect };
  // Apply DOM mutations strictly after React hydration to prevent hydration mismatch (#418).
  if (active()) root.dataset.festiveActive = 'true';
  const scheduleInstall = () => requestAnimationFrame(() => setTimeout(install, 0));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scheduleInstall, { once: true });
  else scheduleInstall();
  window.addEventListener('pageshow', install);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) install(); });
  motion.addEventListener('change', () => { if (motion.matches) finishScene?.(); install(); });
})();
