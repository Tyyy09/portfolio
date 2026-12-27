/* ============================================================
   ICHTY TE — PORTFOLIO 2027
   Motion layer: GSAP + ScrollTrigger + Lenis, with graceful
   fallbacks when a library (or motion itself) isn't wanted.
   ============================================================ */

(() => {
  'use strict';

  /* ── Environment ──────────────────────────────────────── */
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const lerp  = (a, b, t) => a + (b - a) * t;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGSAP      = typeof window.gsap !== 'undefined';
  const hasST        = hasGSAP && typeof window.ScrollTrigger !== 'undefined';

  if (reduceMotion) document.documentElement.classList.add('no-motion');
  if (hasST) gsap.registerPlugin(ScrollTrigger);

  /* ── Smooth scroll (Lenis) ────────────────────────────── */
  let lenis = null;
  if (!reduceMotion && typeof window.Lenis !== 'undefined') {
    lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.6
    });
    if (hasGSAP) {
      lenis.on('scroll', () => { if (hasST) ScrollTrigger.update(); });
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
    // Exposed so anchors, devtools and any future page script share one instance.
    window.lenis = lenis;
  }

  const scrollTo = (target) => {
    const el = typeof target === 'string' ? $(target) : target;
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: 0, duration: 1.2 });
    else el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  /* ── Text splitting (own implementation, no plugin) ───── */
  function splitChars(el) {
    if (!el || el.dataset.split === 'done') return [];

    // Walks child nodes rather than reading textContent, so a <br> stays a
    // line break and an <em> keeps its face. Characters are grouped into
    // per-word wrappers: each .split-char is an inline-block, which lets
    // the browser break between any two of them, and a hero that wraps
    // will otherwise tear a word in half.
    const parts = [];
    el.childNodes.forEach((node) => {
      if (node.nodeType === 1 && node.tagName === 'BR') { parts.push({ br: true }); return; }
      const tag = node.nodeType === 1 ? node.tagName.toLowerCase() : null;
      for (const ch of node.textContent) parts.push({ ch, tag });
    });

    el.textContent = '';
    const chars = [];
    let word = null;
    const closeWord = () => { word = null; };
    parts.forEach((p) => {
      if (p.br) { closeWord(); el.appendChild(document.createElement('br')); return; }
      const s = document.createElement('span');
      s.className = 'split-char';
      const text = p.ch === ' ' ? '\u00A0' : p.ch;
      if (p.tag) {
        const keep = document.createElement(p.tag);
        keep.textContent = text;
        s.appendChild(keep);
      } else {
        s.textContent = text;
      }
      if (p.ch === ' ') {
        s.style.width = '0.28em';
        closeWord();
        el.appendChild(s);
      } else {
        if (!word) { word = document.createElement('span'); word.className = 'split-cw'; el.appendChild(word); }
        word.appendChild(s);
      }
      chars.push(s);
    });
    el.dataset.split = 'done';
    return chars;
  }

  function splitWords(el) {
    if (!el || el.dataset.split === 'done') return [];

    // Read the heading one child node at a time, so a word that sits
    // inside an <em> keeps it. Reading textContent, as this used to,
    // flattened the markup and dropped the italic.
    const pieces = [];
    el.childNodes.forEach((node) => {
      const tag = node.nodeType === 1 ? node.tagName.toLowerCase() : null;
      node.textContent.split(/\s+/).filter(Boolean)
        .forEach((w) => pieces.push({ w, tag }));
    });

    el.textContent = '';
    const out = [];
    pieces.forEach(({ w, tag }, i) => {
      const mask = document.createElement('span');
      mask.className = 'split-line';
      mask.style.display = 'inline-block';
      mask.style.verticalAlign = 'top';
      const inner = document.createElement('span');
      inner.className = 'split-word';
      if (tag) {
        const keep = document.createElement(tag);
        keep.textContent = w;
        inner.appendChild(keep);
      } else {
        inner.textContent = w;
      }
      mask.appendChild(inner);
      el.appendChild(mask);
      if (i < pieces.length - 1) el.appendChild(document.createTextNode(' '));
      out.push(inner);
    });
    el.dataset.split = 'done';
    return out;
  }

  /* ══════════════════════════════════════════════════════
     INTRO
     Covers the page while fonts and first paint settle. The bar
     reports real signals — no invented percentage, no fake stages —
     and a failsafe always takes it away.
     ══════════════════════════════════════════════════════ */
  function runIntro() {
    const intro = $('#intro');
    const fill  = $('#intro-bar-fill');
    const MIN_VISIBLE = 420;   // long enough to read, short enough not to annoy
    const FAILSAFE    = 2500;  // never hold the page longer than this

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      document.body.classList.add('ready');
      if (lenis) lenis.start();
      if (intro) {
        intro.classList.add('is-out');
        setTimeout(() => intro.classList.add('is-gone'), 820);
      }
      startHero();
    };

    if (!intro || reduceMotion) { finish(); return; }

    if (lenis) lenis.stop();
    const t0 = performance.now();

    // Each entry is a real thing being waited on.
    const signals = [];
    const watch = (promise) => {
      const slot = { done: false };
      signals.push(slot);
      Promise.resolve(promise)
        .catch(() => {})              // a signal that fails still counts as settled
        .then(() => { slot.done = true; render(); });
    };

    const render = () => {
      const settled = signals.filter((s) => s.done).length;
      const pct = signals.length ? (settled / signals.length) * 100 : 100;
      if (fill) fill.style.width = pct.toFixed(0) + '%';
      if (settled === signals.length) {
        intro.classList.add('is-ready');
        setTimeout(finish, Math.max(0, MIN_VISIBLE - (performance.now() - t0)));
      }
    };

    // 1. Webfonts — the one thing that genuinely reflows the page late.
    watch(document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve());

    // 2. Everything the document pulls in for first paint.
    watch(document.readyState === 'complete'
      ? Promise.resolve()
      : new Promise((res) => addEventListener('load', res, { once: true })));

    render();
    setTimeout(finish, FAILSAFE);
  }

  /* ══════════════════════════════════════════════════════
     HERO — intro, canvas field, rotating role
     ══════════════════════════════════════════════════════ */
  let heroChars = [];

  function initHeroTitle() {
    const title = $('#hero-title');
    if (!title) return;
    heroChars = splitChars(title);
  }

  function startHero() {
    if (!hasGSAP || reduceMotion) return;
    const tl = gsap.timeline();
    if (heroChars.length) {
      gsap.set(heroChars, { yPercent: 108, opacity: 0 });
      tl.to(heroChars, { yPercent: 0, opacity: 1, duration: 1.1, stagger: 0.045, ease: 'expo.out' }, 0);
    }
    // .hero-top went with the coordinates; the bottom row is the only
    // thing left to bring in after the title.
    tl.from('.hero-bottom > *', { y: 26, opacity: 0, duration: 0.9, stagger: 0.09, ease: 'power3.out' }, 0.35);
  }

  /* Rotating role words */
  function initRoleRotator() {
    const wrap = $('#hero-role');
    if (!wrap) return;
    const items = $$('span', wrap);
    if (items.length < 2) return;
    let i = 0;
    setInterval(() => {
      i = (i + 1) % items.length;
      wrap.style.transition = reduceMotion ? 'none' : 'transform 650ms cubic-bezier(0.16,1,0.3,1)';
      items.forEach((s) => { s.style.transform = `translateY(-${i * 100}%)`; s.style.transition = wrap.style.transition; });
    }, 2400);
  }

  /* Hero canvas: a slow flowing line field, driven by a clock, not the pointer */
  function initHeroCanvas() {
    const cv = $('#hero-canvas');
    if (!cv || reduceMotion) return;
    const ctx = cv.getContext('2d');
    let w = 0, h = 0, dpr = Math.min(devicePixelRatio || 1, 2);
    let t = 0, running = true;

    const resize = () => {
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener('resize', resize, { passive: true });

    const accentOf = () => getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() || '255,74,28';

    const draw = () => {
      if (!running) return;
      ctx.clearRect(0, 0, w, h);
      const rows = Math.max(14, Math.round(h / 44));
      const cols = Math.max(26, Math.round(w / 34));
      const rgb = accentOf();
      const light = document.documentElement.getAttribute('data-theme') === 'light';

      for (let r = 0; r < rows; r++) {
        ctx.beginPath();
        // A slow travelling swell crosses the field so one band at a time
        // picks up the accent — the motion is on a timer, not the pointer.
        const crest = (Math.sin(t * 0.22 + r * 0.26) + 1) / 2;
        const lit = Math.max(0, crest - 0.72) / 0.28;
        for (let c = 0; c <= cols; c++) {
          const x0 = (c / cols) * w;
          const y0 = (r / (rows - 1)) * h;
          const wave = Math.sin(x0 * 0.006 + t * 0.6 + r * 0.32) * 9
                     + Math.cos(x0 * 0.013 - t * 0.35 + r * 0.14) * 5
                     + Math.sin(x0 * 0.0022 + t * 0.18) * 14 * crest;
          const y = y0 + wave;
          c === 0 ? ctx.moveTo(x0, y) : ctx.lineTo(x0, y);
        }
        const base = light ? '10,10,12' : '255,255,255';
        ctx.strokeStyle = lit > 0
          ? `rgba(${rgb}, ${(0.06 + lit * 0.34).toFixed(3)})`
          : `rgba(${base}, ${(0.035 + crest * 0.03).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      t += 0.012;
      requestAnimationFrame(draw);
    };
    draw();

    // Pause when the hero leaves the viewport
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => {
        if (e.isIntersecting && !running) { running = true; draw(); }
        else running = e.isIntersecting;
      }, { threshold: 0.01 }).observe(cv);
    }
  }

  /* Contact canvas: slow wireframe rings */
  function initContactCanvas() {
    const cv = $('#contact-canvas');
    if (!cv || reduceMotion) return;
    const ctx = cv.getContext('2d');
    let w, h, dpr = Math.min(devicePixelRatio || 1, 2), t = 0, running = false;

    const resize = () => {
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener('resize', resize, { passive: true });

    const draw = () => {
      if (!running) return;
      ctx.clearRect(0, 0, w, h);
      const cx = w * 0.82, cy = h * 0.5;
      const rgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() || '255,74,28';
      for (let i = 0; i < 26; i++) {
        const p = i / 26;
        const rad = 40 + p * Math.min(w, h) * 0.62;
        const squash = 0.34 + Math.sin(t * 0.5 + p * 3.1) * 0.16;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rad, rad * squash, Math.sin(t * 0.22 + p) * 0.6, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${rgb}, ${0.22 * (1 - p)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      t += 0.006;
      requestAnimationFrame(draw);
    };

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => {
        if (e.isIntersecting && !running) { running = true; draw(); }
        else running = e.isIntersecting;
      }, { threshold: 0.02 }).observe(cv);
    } else { running = true; draw(); }
  }

  /* ══════════════════════════════════════════════════════
     SCROLL REVEALS, SPLITS, COUNTERS
     ══════════════════════════════════════════════════════ */
  function initReveals() {
    // Simple fade-ups (IntersectionObserver so it works without GSAP)
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('visible');
        io.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    $$('.reveal-up').forEach((el) => io.observe(el));

    // Word-by-word headline reveals
    $$('[data-split-words]').forEach((el) => {
      const words = splitWords(el);
      if (!words.length) return;
      if (reduceMotion || !hasGSAP) return;
      gsap.set(words, { yPercent: 110 });
      gsap.to(words, {
        yPercent: 0,
        duration: 1,
        stagger: 0.035,
        ease: 'expo.out',
        scrollTrigger: hasST ? { trigger: el, start: 'top 85%' } : undefined
      });
    });

    // Counters
    const cio = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        cio.unobserve(el);
        const target = parseInt(el.dataset.count, 10) || 0;
        const suffix = el.dataset.suffix || '';
        if (reduceMotion) { el.textContent = target + suffix; return; }
        const dur = 1300, t0 = performance.now();
        const step = (now) => {
          const p = clamp((now - t0) / dur, 0, 1);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = Math.round(target * eased) + (p === 1 ? suffix : '');
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }, { threshold: 0.5 });
    $$('[data-count]').forEach((el) => cio.observe(el));
  }

  /* Spotlight that follows the pointer inside cards */

  /* Subtle 3D tilt */

  /* Parallax on tagged media */
  function initParallax() {
    if (reduceMotion || !hasST) return;
    $$('[data-parallax]').forEach((el) => {
      const amt = parseFloat(el.dataset.parallax) || 0.1;
      gsap.to(el, {
        yPercent: amt * 100,
        ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    });
  }

  /* ══════════════════════════════════════════════════════
     MARQUEES — base drift + scroll-velocity boost
     ══════════════════════════════════════════════════════ */
  function initMarquees() {
    const groups = [];

    const setup = (track, baseSpeed) => {
      if (!track) return;
      // duplicate content until it comfortably overflows twice
      const original = track.innerHTML;
      let guard = 0;
      while (track.scrollWidth < window.innerWidth * 2 && guard < 8) {
        track.innerHTML += original;
        guard++;
      }
      groups.push({ track, x: 0, base: baseSpeed, width: track.scrollWidth / 2 });
    };

    setup($('#ticker-track'), -0.9);
    $$('.logo-marquee').forEach((m) => {
      const dir = parseFloat(m.dataset.speed) || 1;
      setup($('.logo-track', m), -0.55 * dir);
    });

    if (!groups.length || reduceMotion) return;

    let velocity = 0;
    if (lenis) lenis.on('scroll', ({ velocity: v }) => { velocity = v || 0; });
    else {
      let last = scrollY;
      addEventListener('scroll', () => { velocity = (scrollY - last) * 0.5; last = scrollY; }, { passive: true });
    }

    const tick = () => {
      velocity = lerp(velocity, 0, 0.06);
      groups.forEach((g) => {
        g.x += g.base + velocity * (g.base < 0 ? 0.9 : -0.9);
        if (g.width > 0) {
          if (g.x <= -g.width) g.x += g.width;
          if (g.x > 0) g.x -= g.width;
        }
        g.track.style.transform = `translate3d(${g.x.toFixed(2)}px, 0, 0)`;
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    addEventListener('resize', () => {
      groups.forEach((g) => { g.width = g.track.scrollWidth / 2; });
    }, { passive: true });
  }

  /* ══════════════════════════════════════════════════════
     WORK — pinned horizontal gallery
     ══════════════════════════════════════════════════════ */
  function initWork() {
    const section = $('.work');
    const track   = $('#work-track');
    const cards   = $$('.work-card', track || document);
    const idxEl   = $('#work-index');
    const bar     = $('#work-progress-bar');
    if (!section || !track || !cards.length) return;

    const canPin = hasST && !reduceMotion && window.innerWidth > 820;
    if (!canPin) {
      section.classList.add('no-pin');
      // still update the counter from the native horizontal scroll
      track.addEventListener('scroll', () => {
        const p = track.scrollLeft / Math.max(1, track.scrollWidth - track.clientWidth);
        if (bar) bar.style.width = `${p * 100}%`;
        if (idxEl) idxEl.textContent = String(Math.min(cards.length, Math.round(p * (cards.length - 1)) + 1)).padStart(2, '0');
      }, { passive: true });
      return;
    }

    const distance = () => Math.max(0, track.scrollWidth - window.innerWidth + 40);

    const tween = gsap.to(track, {
      x: () => -distance(),
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: () => '+=' + (distance() + window.innerHeight * 0.4),
        pin: true,
        scrub: 0.8,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = self.progress;
          if (bar) bar.style.width = `${p * 100}%`;
          if (idxEl) {
            const n = clamp(Math.round(p * (cards.length - 1)) + 1, 1, cards.length);
            idxEl.textContent = String(n).padStart(2, '0');
          }
        }
      }
    });

    // Cards rise and settle as they cross into view horizontally.
    // containerAnimation links these triggers to the scrubbed track tween.
    cards.forEach((card) => {
      gsap.fromTo(card,
        { y: 42, opacity: 0.45, scale: 0.97 },
        {
          y: 0, opacity: 1, scale: 1, ease: 'none',
          scrollTrigger: {
            trigger: card,
            containerAnimation: tween,
            start: 'left 92%',
            end: 'left 45%',
            scrub: true
          }
        }
      );
      // Media drifts the other way for depth
      const img = card.querySelector('.work-card-media img');
      if (img) {
        gsap.fromTo(img, { xPercent: -6 }, {
          xPercent: 6, ease: 'none',
          scrollTrigger: { trigger: card, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true }
        });
      }
    });
  }

  /* ══════════════════════════════════════════════════════
     VISUAL — drag strip with inertia
     ══════════════════════════════════════════════════════ */
  function initDragStrip() {
    const strip = $('#drag-strip');
    const track = $('#drag-track');
    if (!strip || !track) return;

    let x = 0, targetX = 0, velocity = 0;
    let dragging = false, startX = 0, startTarget = 0, raf = null;

    const maxScroll = () => Math.max(0, track.scrollWidth - strip.clientWidth + 40);

    const render = () => {
      x = lerp(x, targetX, 0.12);
      track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
      if (Math.abs(x - targetX) > 0.4 || dragging) raf = requestAnimationFrame(render);
      else raf = null;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(render); };

    strip.addEventListener('pointerdown', (e) => {
      dragging = true;
      startX = e.clientX;
      startTarget = targetX;
      strip.setPointerCapture(e.pointerId);
      strip.style.cursor = 'grabbing';
      kick();
    });
    strip.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      targetX = clamp(startTarget + (e.clientX - startX) * 1.25, -maxScroll(), 0);
    });
    const end = () => { dragging = false; strip.style.cursor = ''; kick(); };
    strip.addEventListener('pointerup', end);
    strip.addEventListener('pointercancel', end);
    strip.addEventListener('pointerleave', () => { if (dragging) end(); });

    // Horizontal wheel / trackpad
    strip.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      targetX = clamp(targetX - e.deltaX, -maxScroll(), 0);
      kick();
    }, { passive: false });

    // Gentle scroll-linked drift so it moves even without interaction
    if (hasST && !reduceMotion) {
      gsap.to({}, {
        scrollTrigger: {
          trigger: strip,
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
          onUpdate: (self) => {
            if (dragging) return;
            targetX = clamp(-self.progress * maxScroll() * 0.85, -maxScroll(), 0);
            kick();
          }
        }
      });
    }
  }

  /* ══════════════════════════════════════════════════════
     PATH — timeline line draw
     ══════════════════════════════════════════════════════ */
  function initTimeline() {
    const fill = $('#tl-line-fill');
    const section = $('.path');
    if (!fill || !section) return;

    // The rule used to span the whole section, so it ran up beside the
    // heading and hung below the last entry, joining nothing at either
    // end. Fit it to the dots instead. offsetTop is used rather than
    // getBoundingClientRect because the items carry a GSAP transform
    // before their reveal fires, which would throw the measurement off.
    const line = $('.tl-line');
    const layoutTop = (el) => { let y = 0; while (el) { y += el.offsetTop; el = el.offsetParent; } return y; };
    const fitLine = () => {
      const dots = $$('.tl-dot', section);
      if (!line || dots.length < 2) return;
      const host  = line.offsetParent;
      if (!host) return;
      const mid   = (d) => layoutTop(d) + d.offsetHeight / 2;
      const first = mid(dots[0]);
      line.style.top    = (first - layoutTop(host)) + 'px';
      line.style.height = (mid(dots[dots.length - 1]) - first) + 'px';
    };
    fitLine();
    addEventListener('resize', fitLine, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitLine);

    if (!hasST || reduceMotion) { fill.style.height = '100%'; return; }
    ScrollTrigger.addEventListener('refresh', fitLine);
    gsap.to(fill, {
      height: '100%',
      ease: 'none',
      scrollTrigger: { trigger: section, start: 'top 70%', end: 'bottom 80%', scrub: true }
    });
    gsap.from('.tl-item', {
      y: 40, opacity: 0, duration: 0.9, stagger: 0.12, ease: 'power3.out',
      scrollTrigger: { trigger: section, start: 'top 70%' }
    });
  }

  /* ══════════════════════════════════════════════════════
     NAV — time, scroll state, scroll-spy, menu, scramble
     ══════════════════════════════════════════════════════ */
  function initNav() {
    const header = $('#site-header');
    const bar    = $('#scroll-progress-bar');
    const links  = $$('.nav-link');
    const menu   = $('#menu');
    const burger = $('#hamburger');

    // Header state + progress
    const onScroll = () => {
      const y = scrollY || document.documentElement.scrollTop;
      header && header.classList.toggle('scrolled', y > 40);
      if (bar) {
        const max = document.documentElement.scrollHeight - innerHeight;
        bar.style.width = `${clamp(y / Math.max(1, max), 0, 1) * 100}%`;
      }
    };
    if (lenis) lenis.on('scroll', onScroll);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Scroll spy
    const sections = ['#about', '#stack', '#work', '#visual'].map((s) => $(s)).filter(Boolean);
    if ('IntersectionObserver' in window && sections.length) {
      const spy = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          links.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === `#${e.target.id}`));
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      sections.forEach((s) => spy.observe(s));
    }

    // Menu
    const setMenu = (open) => {
      if (!menu) return;
      menu.classList.toggle('open', open);
      menu.setAttribute('aria-hidden', open ? 'false' : 'true');
      document.body.classList.toggle('menu-open', open);
      burger && burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      burger && burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      if (lenis) open ? lenis.stop() : lenis.start();
    };
    burger && burger.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

    // Anchor handling (works with Lenis)
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      if (!id || id === '#') return;
      const target = $(id);
      if (!target) return;
      e.preventDefault();
      setMenu(false);
      // let the menu close before scrolling
      setTimeout(() => scrollTo(target), menu && menu.classList.contains('open') ? 300 : 0);
    });

    // Scramble on hover
    // Case-matched pools: nav labels are sentence case now, so scrambling
    // with an all-caps pool would read as noise rather than as the word.
    const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#%&@';
    const LOWER = 'abcdefghijklmnopqrstuvwxyz/\\~';
    const glyphFor = (ch) => {
      const pool = ch === ch.toUpperCase() ? UPPER : LOWER;
      return pool[(Math.random() * pool.length) | 0];
    };
    $$('[data-scramble] span').forEach((el) => {
      const final = el.textContent;
      let frame = 0, id = null;
      const parent = el.closest('[data-scramble]');
      parent.addEventListener('pointerenter', () => {
        if (reduceMotion) return;
        cancelAnimationFrame(id);
        frame = 0;
        const run = () => {
          el.textContent = final
            .split('')
            .map((c, i) => (i < frame / 2.4 ? final[i] : glyphFor(c)))
            .join('');
          frame++;
          if (frame / 2.4 < final.length + 1) id = requestAnimationFrame(run);
          else el.textContent = final;
        };
        run();
      });
      parent.addEventListener('pointerleave', () => { cancelAnimationFrame(id); el.textContent = final; });
    });

    // Back to top
    const top = $('#to-top');
    top && top.addEventListener('click', () => scrollTo('#home'));

    const year = $('#year');
    if (year) year.textContent = new Date().getFullYear();
  }

  /* ══════════════════════════════════════════════════════
     THEME
     ══════════════════════════════════════════════════════ */
  function initTheme() {
    const btn  = $('#theme-toggle');
    const root = document.documentElement;
    const meta = $('meta[name="theme-color"]');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      if (next === 'light') root.setAttribute('data-theme', 'light');
      else root.removeAttribute('data-theme');
      if (meta) meta.setAttribute('content', next === 'light' ? '#f1eee7' : '#08080a');
      try { localStorage.setItem('theme', next); } catch { /* storage blocked */ }
    });
  }

  /* ══════════════════════════════════════════════════════
     BOOT
     ══════════════════════════════════════════════════════ */
  function boot() {
    initHeroTitle();
    initTheme();
    initNav();
    initReveals();
    initParallax();
    initHeroCanvas();
    initContactCanvas();
    initRoleRotator();
    initMarquees();
    initWork();
    initDragStrip();
    initTimeline();
    runIntro();

    if (hasST) {
      // Fonts change metrics; recalculate once they land.
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => ScrollTrigger.refresh());
      }
      addEventListener('load', () => ScrollTrigger.refresh());
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
