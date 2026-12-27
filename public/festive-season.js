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

  function install() {
    clearTimeout(timer);
    const enabled = active();
    if (enabled) {
      root.dataset.festiveActive = 'true';
      if (!document.getElementById('home') && !document.querySelector('.winter-ribbon')) {
        document.body.insertAdjacentHTML('afterbegin', `<div data-seasonal class="winter-ribbon"><a href="/#products">Christmas &amp; New Year · ${festivePercent}% off honey through ${until} →</a></div>`);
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
