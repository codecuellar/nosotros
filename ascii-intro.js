/* Original procedural ASCII scenes. No assets, libraries, network or persistence required. */
(() => {
  'use strict';
  const DAY = 86400000;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const smooth = n => { n = clamp(n, 0, 1); return n * n * (3 - 2 * n); };
  const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const palette = ['#236746', '#39915d', '#76be88', '#bc2446', '#f4c564', '#fa91bb', '#80b9e9', '#647b91', '#a7baca', '#fff0ce', '#65463a', '#9659bc'];
  const glyphs = ['.', ':', '+', '*', 'o', '@', '#', '=', '/'];
  const stats = { frames: 0, fps: 0, points: 0, drawnPoints: 0, maxPoints: 20000, dpr: 1, renderMs: 0, averageRenderMs: 0, elapsedMs: 0, totalMs: 0, active: false, replay: false, season: '', error: null };
  let session = null;

  /** Local civil dates, represented in UTC only for DST-safe subtraction. */
  function dateInfo(date = new Date(), mode = 'auto') {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) throw new TypeError('dateInfo necesita una fecha válida.');
    const y = date.getFullYear(), m = date.getMonth(), d = date.getDate();
    const season = mode === 'christmas' || (mode !== 'romantic' && (m === 10 || m === 11 || (m === 0 && d <= 6))) ? 'christmas' : 'romantic';
    const dateText = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
    let year = y;
    if (m === 11 && d > 25) year++;
    const today = Date.UTC(y, m, d);
    const days = Math.max(0, Math.round((Date.UTC(year, 11, 25) - today) / DAY));
    let countdown;
    if (m === 11 && d === 24) countdown = '¡Hoy es Nochebuena!';
    else if (m === 11 && d === 25) countdown = '¡Feliz Navidad!';
    else countdown = `Falta${days === 1 ? '' : 'n'} ${days} día${days === 1 ? '' : 's'} para Navidad`;
    return { dateText, countdown, season, days };
  }

  function settings() {
    const config = typeof CONFIG !== 'undefined' ? CONFIG : (window.CONFIG || {});
    const supplied = config.asciiIntro || {};
    return {
      mode: ['auto', 'christmas', 'romantic'].includes(supplied.mode) ? supplied.mode : 'auto',
      duration: clamp(finite(supplied.durationMs, 11500), 10000, 12000),
      hold: clamp(finite(supplied.holdMs, 5000), 5000, 5000),
      limit: Math.floor(clamp(finite(supplied.maxPoints, 20000), 100, 20000)),
      dpr: clamp(finite(supplied.dpr, 1.5), 0.5, 1.5),
      message: typeof config.bienvenida === 'string' ? config.bienvenida : 'Mi lugar favorito siempre es con vos.'
    };
  }

  // Seeded sampling keeps resize, entrance and replay geometrically continuous.
  function makeScene(season, limit) {
    let seed = season === 'christmas' ? 73129 : 1907;
    const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const groups = { foliage: [], ribbon: [], ornaments: [], rocks: [], gifts: [], star: [], snow: [], heart: [] };
    function put(group, x, y, z, color, glyph, reveal, size = 1) {
      groups[group].push({ x, y, z, color, glyph, reveal, size, phase: rand() * Math.PI * 2 });
    }
    if (season === 'christmas') {
      // Six overlapping conical skirts, rather than a flat triangular silhouette.
      for (let layer = 0; layer < 6; layer++) {
        const top = -1.32 + layer * 0.32;
        const radius = 0.31 + layer * 0.15;
        for (let i = 0; i < 1400; i++) {
          const h = Math.sqrt(rand()), a = rand() * Math.PI * 2;
          const r = radius * h * (0.92 + rand() * 0.08);
          put('foliage', Math.cos(a) * r, top + h * 0.68, Math.sin(a) * r,
            layer % 3, i % 3 === 0 ? 2 : 3, 0.02 + (5 - layer) * 0.022 + rand() * 0.07);
        }
      }
      for (let i = 0; i < 65; i++) {
        const a = rand() * Math.PI * 2;
        put('rocks', Math.cos(a) * 0.105, 1.0 + rand() * 0.35, Math.sin(a) * 0.105, 10, 6, rand() * 0.09);
      }
      for (let i = 0; i < 1800; i++) {
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 1.12;
        const seam = Math.sin(a * 18 + Math.floor(r * 8) * 0.8);
        const ridge = Math.sin(r * 38 + Math.sin(a * 9) * 0.6);
        put('rocks', Math.cos(a) * r, 1.40 - Math.abs(ridge) * 0.055 + (rand() - 0.5) * 0.035, Math.sin(a) * r * 0.72, seam > 0.72 || ridge < -0.65 ? 7 : 8, seam > 0.85 ? 0 : i % 2 ? 4 : 6, 0.50 + rand() * 0.04);
      }
      for (let i = 0; i < 1000; i++) {
        const v = i / 999, a = v * Math.PI * 2 * 4.3;
        const r = 0.15 + v * 0.91;
        put('ribbon', Math.cos(a) * r, -1.15 + v * 2.27 + (i % 3 - 1) * 0.014, Math.sin(a) * r, 3, 7, 0.32 + v * 0.10, 1.12);
      }
      for (let ball = 0; ball < 24; ball++) {
        const v = 0.15 + (ball / 24) * 0.82, a = ball * 2.39996;
        const r = 0.12 + v * 1.04, cy = -1.15 + v * 2.2;
        for (let j = 0; j < 50; j++) {
          const az = j * 2.39996, by = 1 - 2 * (j + 0.5) / 50, br = Math.sqrt(1 - by * by) * 0.055;
          put('ornaments', Math.cos(a) * r + Math.cos(az) * br, cy + by * 0.055, Math.sin(a) * r + Math.sin(az) * br, [3, 4, 5, 6][ball % 4], j === 0 ? 2 : 4, 0.66 + rand() * 0.04, 1.22);
        }
      }
      // Filled, slightly extruded five-point star. Its tips are sampled explicitly.
      const starVertices = Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.095 : 0.225;
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
      for (let i = 0; i < 600; i++) {
        const edge = i % 10, a = starVertices[edge], b = starVertices[(edge + 1) % 10];
        const t = rand(), r = i < 180 ? 1 : Math.sqrt(rand());
        put('star', (a[0] * (1 - t) + b[0] * t) * r, -1.48 + (a[1] * (1 - t) + b[1] * t) * r, (rand() - 0.5) * 0.06, i % 5 ? 4 : 9, 3, 0.31 + rand() * 0.025, 1.12);
      }
      const gift = (cx, cz, width, height, color) => {
        const cy = 1.35 - height / 2;
        for (let i = 0; i < 400; i++) {
          let x = (rand() - 0.5) * width, y = (rand() - 0.5) * height, z = (rand() - 0.5) * width;
          const face = i % 3;
          if (face === 0) x = (i % 2 ? -1 : 1) * width / 2;
          if (face === 1) z = (i % 2 ? -1 : 1) * width / 2;
          if (face === 2) y = -height / 2;
          const ribbon = Math.abs(x) < width * 0.13 || Math.abs(z) < width * 0.13;
          put('gifts', cx + x, cy + y, cz + z, ribbon ? 4 : color, ribbon ? 2 : 6, 0.53 + rand() * 0.04);
        }
        for (let i = 0; i < 80; i++) {
          const t = i / 80 * Math.PI * 2;
          put('gifts', cx + Math.sin(t) * width * 0.35, cy - height / 2 - Math.abs(Math.sin(t * 2)) * 0.09, cz + Math.sin(t * 2) * width * 0.13, 4, 2, 0.57 + rand() * 0.02);
        }
      };
      gift(-0.82, 0.40, 0.39, 0.38, 3);
      gift(0.69, 0.52, 0.43, 0.30, 6);
      gift(0.20, 0.88, 0.32, 0.41, 11);
      gift(-0.15, -0.75, 0.30, 0.34, 1);
    } else {
      // Parametric heart outline swept through an ellipsoidal depth volume.
      for (let i = 0; i < 1850; i++) {
        const t = rand() * Math.PI * 2, depth = rand() * 2 - 1;
        const scale = Math.sqrt(1 - depth * depth);
        const x = 16 * Math.pow(Math.sin(t), 3) / 13;
        const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 13;
        put('heart', x * scale, y * scale - 0.08, depth * 0.56, [3, 5, 5, 9][i % 4], i % 4 === 0 ? 3 : 2, 0.08 + rand() * 0.57, 1.08);
      }
    }
    for (let i = 0; i < 115; i++) put('snow', (rand() - 0.5) * 5.4, (rand() - 0.5) * 4.5, (rand() - 0.5) * 3.4, 8, 0, rand() * 0.12, 0.65);
    // Proportional per-group sampling preserves every detail even under a smaller configured budget.
    const total = Object.values(groups).reduce((sum, group) => sum + group.length, 0);
    const result = [];
    for (const [name, group] of Object.entries(groups)) {
      const count = Math.floor(group.length * Math.min(1, limit / total));
      for (let i = 0; i < count; i++) result.push({ ...group[Math.floor(i * group.length / count)], group: name });
    }
    return result;
  }

  function makeAtlas(dpr) {
    const cell = Math.ceil(22 * dpr), shades = [0.48, 0.76, 1];
    const atlas = document.createElement('canvas'); // Offscreen, including browsers without OffscreenCanvas.
    atlas.width = cell * glyphs.length;
    atlas.height = cell * palette.length * shades.length;
    const ctx = atlas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('No hay contexto para el atlas ASCII.');
    ctx.font = `bold ${Math.round(16 * dpr)}px monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    palette.forEach((color, p) => shades.forEach((shade, s) => {
      ctx.globalAlpha = shade; ctx.fillStyle = color;
      glyphs.forEach((glyph, g) => ctx.fillText(glyph, (g + 0.5) * cell, (p * shades.length + s + 0.5) * cell));
    }));
    return { canvas: atlas, cell };
  }

  function start(replay = false) {
    if (session) return false; // No restart or shortening of an unskippable entrance.
    const root = document.getElementById('welcome');
    const app = document.getElementById('app');
    if (!root) return false;
    let state;
    try {
      const config = settings(), info = dateInfo(new Date(), replay ? 'christmas' : config.mode);
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const duration = config.duration, fadeMs = 520;
      const totalMs = reduced ? config.hold : duration + config.hold + fadeMs;
      const oldFocus = document.activeElement;
      const appWasInert = app ? app.hasAttribute('inert') : false;
      state = { root, app, oldFocus, appWasInert, replay, frame: 0, watchdog: 0, timer: 0, resize: null, key: null, started: performance.now(), duration: totalMs, reduced, disposed: false };
      session = state;
      Object.assign(stats, { frames: 0, fps: 0, points: 0, drawnPoints: 0, maxPoints: config.limit, active: true, replay, reason: null, season: info.season, error: null, renderMs: 0, averageRenderMs: 0, elapsedMs: 0, totalMs, holdMs: config.hold, constructionMs: reduced ? 0 : duration, fadeMs: reduced ? 0 : fadeMs });
      if (!replay) state.watchdog = window.setTimeout(() => finish(state, 'watchdog'), 20000);
      if (app) app.inert = true;
      root.className = 'ascii-intro';
      root.hidden = false;
      root.inert = false;
      root.removeAttribute('aria-hidden');
      root.removeAttribute('style');
      root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
      root.setAttribute('aria-labelledby', 'ascii-intro-title'); root.tabIndex = -1;
      root.replaceChildren();
      const canvas = document.createElement('canvas');
      canvas.className = 'ascii-intro__canvas'; canvas.setAttribute('aria-hidden', 'true');
      const copy = document.createElement('div'); copy.className = 'ascii-intro__copy';
      const title = document.createElement('h2'); title.id = 'ascii-intro-title'; title.className = 'ascii-intro__title';
      title.textContent = info.season === 'christmas' ? 'Un poquito de magia, para nosotros.' : 'Siempre, de a dos.';
      const date = document.createElement('p'); date.className = 'ascii-intro__date';
      const countdown = document.createElement('p'); countdown.className = 'ascii-intro__countdown';
      const dateLetters = Array.from('Hoy es ' + info.dateText), countdownLetters = Array.from(info.countdown);
      date.setAttribute('aria-label',dateLetters.join('')); countdown.setAttribute('aria-label',info.countdown);
      const message = document.createElement('p'); message.className = 'ascii-intro__message';
      // Accessible complete text; visual characters are typed without live-region chatter.
      message.setAttribute('aria-label', config.message);
      const typed = document.createElement('span'); typed.setAttribute('aria-hidden', 'true'); message.append(typed);
      copy.append(title, date, countdown, message); root.append(canvas, copy);
      let close = null;
      if (replay) {
        close = document.createElement('button'); close.type = 'button'; close.className = 'ascii-intro__close'; close.textContent = 'Cerrar';
        close.addEventListener('click', () => finish(state, 'close')); root.append(close);
      }
      state.key = event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); if (replay) finish(state, 'close'); }
        if (event.key === 'Tab') { event.preventDefault(); (close || root).focus({ preventScroll: true }); }
      };
      window.addEventListener('keydown', state.key, true);
      root.focus({ preventScroll: true });
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('Canvas 2D no disponible.');
      const points = makeScene(info.season, config.limit);
      stats.points = points.length;
      let width = 0, height = 0, dpr = 1, atlas, scale = 1;
      let cols = 0, rows = 0, cellWidth = 4, cellHeight = 6.4;
      let depths = new Float32Array(0), codes = new Uint16Array(0), alphas = new Float32Array(0);
      function resize() {
        width = Math.max(1, root.clientWidth); height = Math.max(1, canvas.clientHeight);
        dpr = Math.min(window.devicePixelRatio || 1, config.dpr, 1.5);
        canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        scale = Math.min(width / 3.7, height / 3.65, 185);
        cellWidth = clamp(width / 105, 3, 5); cellHeight = cellWidth * 1.6;
        cols = Math.ceil(width / cellWidth); rows = Math.ceil(height / cellHeight);
        const cells = cols * rows;
        if (depths.length !== cells) {
          depths = new Float32Array(cells); codes = new Uint16Array(cells); alphas = new Float32Array(cells);
        }
        stats.columns = cols; stats.rows = rows;
        atlas = makeAtlas(dpr); stats.dpr = dpr;
      }
      state.resize = () => { try { resize(); if (reduced) render(0); } catch (error) { fail(state, error); } };
      window.addEventListener('resize', state.resize, { passive: true });
      resize();
      const letters = Array.from(config.message), totalLetters = dateLetters.length + countdownLetters.length + letters.length;
      let previousText = -1, lastPaint = -Infinity, fpsStart = performance.now(), fpsFrames = 0, totalRender = 0;
      function render(elapsed) {
        const begin = performance.now();
        const progress = replay || reduced ? 1 : clamp(elapsed / duration, 0, 1);
        const angle = reduced ? 0.35 : 0.35 + elapsed * 0.00022;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        ctx.fillStyle = '#030504'; ctx.fillRect(0, 0, width, height);
        let visible = 0;
        depths.fill(-Infinity); codes.fill(0);
        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          const alpha = replay || reduced ? 1 : smooth((progress - p.reveal) / 0.095);
          if (alpha <= 0) continue;
          let x = p.x, y = p.y, z = p.z;
          if (p.group === 'snow' && !reduced) {
            y = ((y + 2.25 + elapsed * 0.00019) % 4.5) - 2.25;
            x += Math.sin(elapsed * 0.00027 + p.phase) * 0.09;
          }
          const rx = x * cos + z * sin, rz = z * cos - x * sin;
          const perspective = 5.5 / (5.5 - rz);
          const col = Math.floor((width / 2 + rx * scale * perspective) / cellWidth);
          const row = Math.floor((height / 2 + (y + rz * 0.055) * scale * perspective) / cellHeight);
          if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
          const index = row * cols + col;
          if (rz <= depths[index]) continue;
          const radial = Math.sqrt(rx * rx + rz * rz) || 1;
          const light = (rx * -0.35 + rz * 0.8) / radial + 0.2 - y * 0.08;
          const shade = p.group === 'star' ? 2 : light < -0.2 ? 0 : light < 0.5 ? 1 : 2;
          depths[index] = rz;
          codes[index] = 1 + (p.color * 3 + shade) * glyphs.length + p.glyph;
          alphas[index] = alpha * (p.group === 'snow' ? 0.55 : 1);
        }
        for (let index = 0; index < codes.length; index++) {
          if (!codes[index]) continue;
          const code = codes[index] - 1;
          ctx.globalAlpha = alphas[index];
          ctx.drawImage(atlas.canvas, (code % glyphs.length) * atlas.cell, Math.floor(code / glyphs.length) * atlas.cell, atlas.cell, atlas.cell,
            (index % cols) * cellWidth - cellWidth * 0.3, Math.floor(index / cols) * cellHeight - cellHeight * 0.08, cellWidth * 1.6, cellHeight * 1.16);
          visible++;
        }
        ctx.globalAlpha = 1;
        const typing = replay || reduced ? 1 : smooth((elapsed - (duration - 3000)) / 3000);
        const length = Math.floor(typing * totalLetters);
        if (length !== previousText) {
          date.textContent = dateLetters.slice(0,length).join('');
          countdown.textContent = countdownLetters.slice(0,Math.max(0,length-dateLetters.length)).join('');
          typed.textContent = letters.slice(0,Math.max(0,length-dateLetters.length-countdownLetters.length)).join('');
          previousText = length;
        }
        // All copy completes first; preserve five full seconds before the exit fade.
        root.style.opacity = replay || reduced ? '1' : String(1 - smooth((elapsed - duration - config.hold) / fadeMs));
        stats.frames++; fpsFrames++; stats.drawnPoints = visible;
        stats.elapsedMs = Math.round(elapsed); stats.renderMs = performance.now() - begin;
        totalRender += stats.renderMs; stats.averageRenderMs = totalRender / stats.frames;
        const now = performance.now();
        if (now - fpsStart >= 1000) { stats.fps = fpsFrames * 1000 / (now - fpsStart); fpsFrames = 0; fpsStart = now; }
      }
      function tick(now) {
        if (state.disposed) return;
        try {
          const elapsed = now - state.started;
          if (!replay && elapsed >= totalMs) { finish(state, 'complete'); return; }
          if (now - lastPaint >= 1000 / 30) {
            lastPaint = now - ((now - (Number.isFinite(lastPaint) ? lastPaint : now)) % (1000 / 30));
            render(elapsed);
          }
          state.frame = requestAnimationFrame(tick);
        } catch (error) { fail(state, error); }
      }
      render(0);
      if (reduced) {
        if (!replay) state.timer = window.setTimeout(() => finish(state, 'complete'), config.hold);
      } else state.frame = requestAnimationFrame(tick);
      return true;
    } catch (error) {
      if (state) fail(state, error);
      else { stats.error = String(error); root.hidden = true; if (app) app.inert = false; }
      return false;
    }
  }

  function finish(state, reason) {
    if (state.disposed) return;
    state.disposed = true;
    cancelAnimationFrame(state.frame); clearTimeout(state.timer); clearTimeout(state.watchdog);
    if (state.resize) window.removeEventListener('resize', state.resize);
    if (state.key) window.removeEventListener('keydown', state.key, true);
    state.root.hidden = true; state.root.inert = true; state.root.setAttribute('aria-hidden', 'true');
    state.root.style.removeProperty('opacity');
    if (state.app) {
      state.app.inert = state.replay ? state.appWasInert : false;
      // Main integration replaces the legacy welcome initialization. No legacy inert flags are set here.
    }
    stats.active = false; stats.reason = reason; stats.elapsedMs = Math.round(performance.now() - state.started);
    session = null;
    const focus = state.oldFocus && state.oldFocus.isConnected && state.oldFocus !== document.body && !state.oldFocus.closest('#welcome') ? state.oldFocus : document.querySelector('#app button, #app a[href]');
    if (focus && !focus.closest('[inert]')) focus.focus({ preventScroll: true });
    window.dispatchEvent(new CustomEvent('asciiintro:finished', { detail: { replay: state.replay, reason } }));
  }
  function fail(state, error) {
    stats.error = error instanceof Error ? error.message : String(error);
    console.error('[AsciiIntro]', error); finish(state, 'error');
  }
  // The old global is deliberately harmless, even if a stale callback invokes it.
  window.skipWelcome = () => false;
  window.AsciiIntro = Object.freeze({ dateInfo, start: () => start(false), replay: () => start(true), stats });
  window.addEventListener('pageshow', event => {
    // A bfcache restore during the entrance must not leave a frozen modal/inert app.
    if (event.persisted && session) {
      const current = session;
      if (!current.replay && performance.now() - current.started >= current.duration) finish(current, 'bfcache');
    }
  });
  start(false);
})();
