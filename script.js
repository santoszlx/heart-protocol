(() => {
  'use strict';

  // ===================================================================
  // 1. CONSTANTS
  // ===================================================================
  const PHRASE = 'I love you';
  const CENTRAL_TEXT = 'Love you.';

  const TEXT_FONT = `'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', sans-serif`;

  // Quantized palette: every text is one of these, so the whole heart
  // needs only PALETTE.length * GLOW_BLUR.length pre-rendered sprites.
  const PALETTE = ['#e21b46', '#ff2d55', '#ff5477', '#ff7f9b', '#ffc2cf'];
  const PALETTE_WEIGHTS = [0.2, 0.34, 0.26, 0.15, 0.05];

  const GLOW_BLUR = [0, 6, 14]; // per tier, in CSS px, baked into sprites
  const GLOW_COLOR = 'rgba(255, 52, 92, 0.9)';
  const TIERS = GLOW_BLUR.length;

  const ROW_STAGGER = 46; // ms between consecutive rows lighting up
  const IN_ROW_SPREAD = 200; // ms from row centre outward
  const GROW_DURATION = 780; // ms for a single text to fully appear
  const RISE_DISTANCE = 7; // px a text drifts up while appearing

  const CENTRAL_AT = 0.85; // fraction of the build after which "Love you." fades in
  const CENTRAL_FADE = 950;

  const PULSE_PERIOD = 3400; // ms
  const PULSE_AMOUNT = 0.015;

  const REPULSE_RADIUS = 95;
  const REPULSE_RADIUS_SQ = REPULSE_RADIUS * REPULSE_RADIUS;
  const REPULSE_STRENGTH = 15;

  // Sprites are rendered slightly above their on-screen size so the
  // pulse never scales them past 1:1 and softens the glyphs.
  const SPRITE_OVERSAMPLE = 1.12;

  // ===================================================================
  // 2. STATE
  // ===================================================================
  const canvas = document.getElementById('heart-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  let width = 0;
  let height = 0;
  let dpr = 1;
  let centerX = 0;
  let centerY = 0;
  let heartScale = 1;
  let heartWidthPx = 0;
  let isMobile = false;

  let fontSize = 9;
  let phraseWidth = 0;

  let sprites = []; // colorIndex * TIERS + glowTier -> { img, w, h }
  let backdrop = null; // low-res cached radial glow
  let centralSprite = null; // pre-rendered "Love you." with its white glow
  let haloSprite = null; // soft darkening behind the central text

  let particles = [];
  let buildDuration = 0;
  let centralStart = 0;

  let heartStarted = false;
  let heartStartTime = 0;

  const mouse = { x: -9999, y: -9999, active: false };

  // ===================================================================
  // 3. HEART GEOMETRY
  // ===================================================================
  const HEART_STEPS = 720;
  const heartX = new Float64Array(HEART_STEPS);
  const heartY = new Float64Array(HEART_STEPS);
  const polyX = new Float64Array(HEART_STEPS);
  const polyY = new Float64Array(HEART_STEPS);
  const bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0, cx: 0, cy: 0, w: 0, h: 0 };

  function computeHeartCurve() {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < HEART_STEPS; i++) {
      const t = (i / HEART_STEPS) * Math.PI * 2;
      const s = Math.sin(t);
      const x = 16 * s * s * s;
      const y =
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t);
      heartX[i] = x;
      heartY[i] = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    bounds.minX = minX;
    bounds.maxX = maxX;
    bounds.minY = minY;
    bounds.maxY = maxY;
    bounds.cx = (minX + maxX) / 2;
    bounds.cy = (minY + maxY) / 2;
    bounds.w = maxX - minX;
    bounds.h = maxY - minY;
  }

  function projectOutline() {
    for (let i = 0; i < HEART_STEPS; i++) {
      polyX[i] = centerX + (heartX[i] - bounds.cx) * heartScale;
      polyY[i] = centerY - (heartY[i] - bounds.cy) * heartScale;
    }
  }

  // All x-intersections of the outline with a horizontal line, sorted.
  // Paired up they give that row's filled spans (the top of the heart
  // yields two spans because of the cleft between the lobes).
  function spansAtRow(y, out) {
    out.length = 0;
    for (let i = 0, j = HEART_STEPS - 1; i < HEART_STEPS; j = i++) {
      const yi = polyY[i];
      const yj = polyY[j];
      if (yi > y !== yj > y) {
        out.push(polyX[j] + ((polyX[i] - polyX[j]) * (y - yj)) / (yi - yj));
      }
    }
    out.sort((a, b) => a - b);
    return out;
  }

  // ===================================================================
  // 4. OFFSCREEN SPRITES
  // ===================================================================
  function makeSurface(cssW, cssH, scale) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(cssW * scale));
    c.height = Math.max(1, Math.ceil(cssH * scale));
    const c2 = c.getContext('2d');
    c2.setTransform(scale, 0, 0, scale, 0, 0);
    return { canvas: c, ctx: c2 };
  }

  // One sprite per (colour, glow tier). The glow is rasterized once here
  // instead of every frame, which is the whole point of this rewrite.
  function buildSprites() {
    const scale = dpr * SPRITE_OVERSAMPLE;
    const font = `${fontSize.toFixed(2)}px ${TEXT_FONT}`;
    const textH = fontSize * 1.5;

    sprites = new Array(PALETTE.length * TIERS);

    for (let c = 0; c < PALETTE.length; c++) {
      for (let g = 0; g < TIERS; g++) {
        const blur = GLOW_BLUR[g];
        const pad = blur * 1.8 + 3;
        const w = phraseWidth + pad * 2;
        const h = textH + pad * 2;

        const s = makeSurface(w, h, scale);
        const c2 = s.ctx;
        c2.font = font;
        c2.textAlign = 'center';
        c2.textBaseline = 'middle';
        c2.fillStyle = PALETTE[c];
        if (blur > 0) {
          c2.shadowColor = GLOW_COLOR;
          c2.shadowBlur = blur;
        }
        c2.fillText(PHRASE, w / 2, h / 2);
        // Brightest tier gets a second pass so its halo reads deeper.
        if (g === TIERS - 1) c2.fillText(PHRASE, w / 2, h / 2);

        sprites[c * TIERS + g] = { img: s.canvas, w, h };
      }
    }
  }

  // The background glow is a smooth radial, so a quarter-resolution
  // bitmap upscaled every frame is indistinguishable and far cheaper
  // than re-evaluating a full-screen gradient.
  function buildBackdrop() {
    const s = makeSurface(width, height, 0.25);
    const g = s.ctx.createRadialGradient(
      centerX, centerY, 0,
      centerX, centerY, heartWidthPx * 0.95
    );
    g.addColorStop(0, 'rgba(90, 12, 28, 0.55)');
    g.addColorStop(0.4, 'rgba(48, 6, 16, 0.34)');
    g.addColorStop(1, 'rgba(5, 5, 5, 0)');
    s.ctx.fillStyle = g;
    s.ctx.fillRect(0, 0, width, height);
    backdrop = s.canvas;
  }

  function buildCentralSprites() {
    const size = clamp(heartWidthPx * 0.115, 24, 58);
    const font = `600 ${size.toFixed(1)}px ${TEXT_FONT}`;

    ctx.font = font;
    const tw = ctx.measureText(CENTRAL_TEXT).width;

    // "Love you." with its white glow, drawn once.
    const pad = 34;
    const w = tw + pad * 2;
    const h = size * 1.9 + pad * 2;
    const s = makeSurface(w, h, dpr * SPRITE_OVERSAMPLE);
    s.ctx.font = font;
    s.ctx.textAlign = 'center';
    s.ctx.textBaseline = 'middle';
    s.ctx.shadowColor = 'rgba(255, 235, 240, 0.7)';
    s.ctx.shadowBlur = 16;
    s.ctx.fillStyle = '#ffffff';
    s.ctx.fillText(CENTRAL_TEXT, w / 2, h / 2);
    centralSprite = { img: s.canvas, w, h };

    // Soft darkening behind it so the heart texts never hurt legibility.
    const hr = tw * 0.78;
    const hs = makeSurface(hr * 2, hr * 2, 0.25);
    const hg = hs.ctx.createRadialGradient(hr, hr, 0, hr, hr, hr);
    hg.addColorStop(0, 'rgba(5, 5, 5, 0.82)');
    hg.addColorStop(0.55, 'rgba(5, 5, 5, 0.5)');
    hg.addColorStop(1, 'rgba(5, 5, 5, 0)');
    hs.ctx.fillStyle = hg;
    hs.ctx.fillRect(0, 0, hr * 2, hr * 2);
    haloSprite = { img: hs.canvas, w: hr * 2, h: hr * 2 };
  }

  // ===================================================================
  // 5. LAYOUT / RESPONSIVENESS
  // ===================================================================
  function layout() {
    width = window.innerWidth;
    height = window.innerHeight;
    isMobile = width < 700;

    // Cap the backing store on very dense/large displays: fill rate, not
    // particle count, is what makes big screens stutter.
    let ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (width * height * ratio * ratio > 4500000) ratio = 1.5;
    dpr = ratio;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    centerX = width / 2;
    centerY = height * 0.5;

    const aspect = bounds.h / bounds.w;
    const byWidth = Math.min(width * (isMobile ? 0.92 : 0.72), 660);
    const byHeight = (height * (isMobile ? 0.68 : 0.78)) / aspect;
    heartWidthPx = Math.min(byWidth, byHeight);
    heartScale = heartWidthPx / bounds.w;

    fontSize = clamp(heartWidthPx / 76, 6.5, 10);
    ctx.font = `${fontSize.toFixed(2)}px ${TEXT_FONT}`;
    phraseWidth = ctx.measureText(PHRASE).width;

    projectOutline();
    buildSprites();
    buildBackdrop();
    buildCentralSprites();
  }

  // ===================================================================
  // 6. PARTICLE CONSTRUCTION (row scan)
  // ===================================================================
  function weightedPaletteIndex() {
    let r = Math.random();
    for (let i = 0; i < PALETTE_WEIGHTS.length; i++) {
      r -= PALETTE_WEIGHTS[i];
      if (r <= 0) return i;
    }
    return PALETTE.length - 1;
  }

  function pickGlowTier() {
    const r = Math.random();
    if (r < 0.7) return 0;
    if (r < 0.92) return 1;
    return 2;
  }

  function buildParticles() {
    const gapX = fontSize * 0.62;
    const stepX = phraseWidth + gapX;
    const rowHeight = fontSize * 1.16;

    const top = centerY - (bounds.maxY - bounds.cy) * heartScale;
    const bottom = centerY - (bounds.minY - bounds.cy) * heartScale;

    const list = [];
    const xs = [];
    let rowIndex = 0;

    for (let y = top + rowHeight * 0.5; y <= bottom; y += rowHeight) {
      spansAtRow(y, xs);

      for (let s = 0; s + 1 < xs.length; s += 2) {
        const x0 = xs[s];
        const x1 = xs[s + 1];
        const span = x1 - x0;

        let count = Math.floor((span + gapX) / stepX);
        // Narrow rows (the tip, the top of each lobe) get one text shrunk
        // to fit, so the silhouette tapers instead of ending flat.
        let fit = 1;
        if (count < 1) {
          fit = span / phraseWidth;
          if (fit < 0.4) continue;
          count = 1;
        }

        const used = count * stepX * fit - gapX * fit;
        const first = x0 + (span - used) / 2 + (phraseWidth * fit) / 2;
        const mid = (count - 1) / 2;

        for (let i = 0; i < count; i++) {
          const fromCenter = mid > 0 ? Math.abs(i - mid) / mid : 0;
          const rot = (Math.random() - 0.5) * 0.05;
          list.push({
            x: first + i * stepX * fit + (Math.random() - 0.5) * 1.4,
            y: y + (Math.random() - 0.5) * 1.1,
            // trig is constant per text, so resolve it once here
            cos: Math.cos(rot),
            sin: Math.sin(rot),
            baseScale: (0.96 + Math.random() * 0.08) * fit,
            alpha: 0.5 + Math.random() * 0.5,
            sprite: weightedPaletteIndex() * TIERS + pickGlowTier(),
            delay:
              rowIndex * ROW_STAGGER +
              fromCenter * IN_ROW_SPREAD +
              Math.random() * 90,
            bob: Math.random() * Math.PI * 2,
            dx: 0,
            dy: 0,
          });
        }
      }
      rowIndex++;
    }

    // Grouping by sprite keeps drawImage hitting the same source texture
    // for long runs, which the compositor batches well.
    list.sort((a, b) => a.sprite - b.sprite);
    particles = list;

    let maxDelay = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i].delay > maxDelay) maxDelay = list[i].delay;
    }
    buildDuration = maxDelay + GROW_DURATION;
    centralStart = buildDuration * CENTRAL_AT;
  }

  // ===================================================================
  // 7. INTRO SEQUENCE
  // ===================================================================
  const LINES = [
    { tag: '[system]', text: ' Initializing heart.PROTOCOL_v2.0...' },
    { tag: '[system]', text: ' Scanning secure channel... ok' },
    { arrow: '>', text: ' One encrypted package found for you.' },
    { arrow: '>', text: ' Sender: someone who thinks about you.', dim: true },
    { arrow: '>', text: ' Connection established.' },
  ];

  const logEl = document.getElementById('log');
  const actionsEl = document.getElementById('actions');
  const introEl = document.getElementById('intro');
  const decryptBtn = document.getElementById('decrypt');

  const cursorEl = document.createElement('span');
  cursorEl.className = 'cursor';

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function typeLine(def) {
    const line = document.createElement('div');
    line.className = 'line' + (def.dim ? ' line--dim' : '');

    if (def.tag) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = def.tag;
      line.appendChild(tag);
    } else if (def.arrow) {
      const arrow = document.createElement('span');
      arrow.className = 'arrow';
      arrow.textContent = def.arrow;
      line.appendChild(arrow);
    }

    const body = document.createElement('span');
    line.appendChild(body);
    line.appendChild(cursorEl);
    logEl.appendChild(line);

    for (let i = 0; i < def.text.length; i++) {
      body.textContent += def.text[i];
      await sleep(16 + Math.random() * 22);
    }
  }

  async function runIntro() {
    await sleep(420);
    for (let i = 0; i < LINES.length; i++) {
      await typeLine(LINES[i]);
      await sleep(300 + Math.random() * 200);
    }
    await sleep(320);
    actionsEl.classList.add('actions--visible');
    decryptBtn.focus({ preventScroll: true });
  }

  let launched = false;
  function launchHeart() {
    // Ignore clicks while the boot messages are still typing.
    if (launched || !actionsEl.classList.contains('actions--visible')) return;
    launched = true;

    introEl.classList.add('intro--hidden');
    setTimeout(() => {
      introEl.style.display = 'none';
    }, 750);

    // Let the overlay start dissolving before the heart begins drawing.
    setTimeout(() => {
      heartStartTime = performance.now();
      heartStarted = true;
      requestAnimationFrame(render);
    }, 380);
  }

  introEl.addEventListener('click', launchHeart);
  window.addEventListener('keydown', (e) => {
    if (!launched && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      launchHeart();
    }
  });

  // ===================================================================
  // 8. MOUSE INTERACTION
  // ===================================================================
  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
  });
  window.addEventListener('mouseleave', () => {
    mouse.active = false;
  });
  window.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
        mouse.active = true;
      }
    },
    { passive: true }
  );
  window.addEventListener('touchend', () => {
    mouse.active = false;
  });

  // ===================================================================
  // 9. RENDER LOOP
  // ===================================================================
  // While the intro is up the background never changes, so it is painted
  // once instead of every frame. That also stops the panel's
  // backdrop-filter from re-blurring the canvas 60 times a second.
  function drawIdleBackground() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 0.35;
    ctx.drawImage(backdrop, 0, 0, width, height);
  }

  function render(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);

    const t = now - heartStartTime;
    const formed = t < buildDuration ? t / buildDuration : 1;

    ctx.globalAlpha = 0.35 + 0.65 * formed;
    ctx.drawImage(backdrop, 0, 0, width, height);

    // --- pulse ------------------------------------------------------
    const since = t - buildDuration;
    const settle = since <= 0 ? 0 : since >= 1400 ? 1 : since / 1400;
    const wave = Math.sin((since / PULSE_PERIOD) * Math.PI * 2);
    const pulse = 1 + wave * PULSE_AMOUNT * settle;
    // The glow used to breathe via shadowBlur; with baked sprites the
    // same read comes from a gentle alpha swing, at zero cost.
    const glowPulse = 1 + wave * 0.09 * settle;

    // --- texts ------------------------------------------------------
    const mx = mouse.x;
    const my = mouse.y;
    const repelling = mouse.active && settle > 0.02;
    const bobbing = settle > 0;
    const bobPhase = t * 0.0011;
    const bobAmount = 1.1 * settle;

    const list = particles;
    for (let i = 0, n = list.length; i < n; i++) {
      const p = list[i];
      const local = (t - p.delay) / GROW_DURATION;
      if (local <= 0) continue;

      let e, appear;
      if (local >= 1) {
        e = 1;
        appear = 1;
      } else {
        const f = local - 1;
        e = f * f * f + 1;
        appear = local < 0.55 ? local / 0.55 : 1;
      }

      let x = p.x;
      let y = p.y - (1 - e) * RISE_DISTANCE;

      if (bobbing) y += Math.sin(bobPhase + p.bob) * bobAmount;

      // global pulse around the heart centre
      x = centerX + (x - centerX) * pulse;
      y = centerY + (y - centerY) * pulse;

      // mouse repulsion, spring back to rest
      if (repelling) {
        const ddx = x - mx;
        const ddy = y - my;
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < REPULSE_RADIUS_SQ) {
          const dist = Math.sqrt(d2) || 0.0001;
          const f = (1 - dist / REPULSE_RADIUS) * REPULSE_STRENGTH * settle;
          p.dx += ((ddx / dist) * f - p.dx) * 0.16;
          p.dy += ((ddy / dist) * f - p.dy) * 0.16;
        } else if (p.dx !== 0 || p.dy !== 0) {
          p.dx *= 0.9;
          p.dy *= 0.9;
        }
      } else if (p.dx !== 0 || p.dy !== 0) {
        p.dx *= 0.9;
        p.dy *= 0.9;
      }
      x += p.dx;
      y += p.dy;

      const sp = sprites[p.sprite];
      const s = (0.7 + 0.3 * e) * p.baseScale * pulse;
      const a = dpr * s;

      // globalAlpha assignments outside [0,1] are silently ignored by the
      // spec, which would leak the previous particle's alpha -- clamp it.
      const av = p.alpha * appear * glowPulse;
      ctx.globalAlpha = av > 1 ? 1 : av;
      ctx.setTransform(
        a * p.cos, a * p.sin,
        -a * p.sin, a * p.cos,
        dpr * x, dpr * y
      );
      ctx.drawImage(sp.img, -sp.w * 0.5, -sp.h * 0.5, sp.w, sp.h);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // --- central text -----------------------------------------------
    if (t > centralStart) {
      const cl = (t - centralStart) / CENTRAL_FADE;
      const cLocal = cl >= 1 ? 1 : cl;
      const cf = cLocal - 1;
      const ce = cf * cf * cf + 1;
      const cScale = (0.9 + 0.1 * ce) * pulse;

      ctx.globalAlpha = ce;
      ctx.drawImage(
        haloSprite.img,
        centerX - haloSprite.w * 0.5,
        centerY - haloSprite.h * 0.5,
        haloSprite.w,
        haloSprite.h
      );

      const cw = centralSprite.w * cScale;
      const ch = centralSprite.h * cScale;
      ctx.drawImage(
        centralSprite.img,
        centerX - cw * 0.5,
        centerY - ch * 0.5,
        cw,
        ch
      );
    }

    requestAnimationFrame(render);
  }

  // ===================================================================
  // 10. HELPERS
  // ===================================================================
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  // ===================================================================
  // 11. RESIZE
  // ===================================================================
  let resizeTimer = null;
  let lastW = window.innerWidth;
  let lastH = window.innerHeight;

  window.addEventListener('resize', () => {
    // Mobile browsers fire resize when the URL bar hides; ignore small
    // height-only changes so the heart doesn't rebuild mid-animation.
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w === lastW && Math.abs(h - lastH) < 90) return;
    lastW = w;
    lastH = h;

    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      layout();
      buildParticles();
      // If the heart was already built, elapsed time is far past
      // buildDuration, so every text renders complete immediately.
      if (!heartStarted) drawIdleBackground();
    }, 160);
  });

  // ===================================================================
  // 12. INIT
  // ===================================================================
  computeHeartCurve();
  layout();
  buildParticles();
  drawIdleBackground();
  runIntro();
})();
