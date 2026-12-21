const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
const glyphs = {
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  rename: 'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4',
  toChat: 'M3 4h18v13H9l-6 4zM7 9h10M7 13h6',
  toAgent: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  speak: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3',
  chatStop: 'M5 5h14v14H5z',
};
function glyph(key) {
  return (
    '<svg class="uiGlyph" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    glyphs[key] +
    '"/></svg>'
  );
}
for (const key of Object.keys(glyphs)) $('#' + key).insertAdjacentHTML('afterbegin', glyph(key));
function decision(key, title, detail, action) {
  const d = $('#decision');
  if (d.open) return Promise.resolve(false);
  $('#question').textContent = title;
  $('#reason').textContent = detail;
  $('#symbol').innerHTML = glyph(key);
  $('#accept').textContent = action;
  $('#accept').className = key === 'speak' ? 'primary' : 'danger';
  d.returnValue = 'cancel';
  d.showModal();
  return new Promise((resolve) =>
    d.addEventListener('close', () => resolve(d.returnValue === 'ok'), { once: true }),
  );
}
let hud = localStorage.getItem('universe-view') !== 'classic';
let frameId = 0;
let brain = localStorage.getItem('universe-view') !== 'galaxy' && hud;
function brainScene(surface) {
  const c = surface.getContext('2d'),
    data = atob($('#cortex').textContent.trim()),
    n = data.length / 3,
    pts = new Float32Array(data.length),
    v = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) pts[i] = data.charCodeAt(i) - 128;
  // Trace narrow slices through the cortex once. Keep the curves in model space.
  const strands = [];
  for (const axis of [2, 0]) {
    const bins = new Map(),
      step = axis === 2 ? 3 : 6;
    for (let i = 0; i < pts.length; i += 3) {
      const z = Math.floor(pts[i + axis] / step);
      if (!bins.has(z)) bins.set(z, []);
      bins.get(z).push(i);
    }
    for (const bin of bins.values()) {
      while (bin.length) {
        const chain = [bin.pop()];
        for (let side = 0; side < 2; side++) {
          chain.reverse();
          while (bin.length) {
            const a = chain.at(-1),
              b = chain.at(-2) ?? a;
            let best = 66,
              k = -1;
            for (let j = 0; j < bin.length; j++) {
              const q = bin[j];
              let d = 0;
              for (let m = 0; m < 3; m++)
                d += (pts[q + m] - pts[a + m] - 0.48 * (pts[a + m] - pts[b + m])) ** 2;
              if (d < best) {
                best = d;
                k = j;
              }
            }
            if (k < 0) break;
            chain.push(bin[k]);
            bin[k] = bin.at(-1);
            bin.pop();
          }
        }
        if (chain.length > 6) {
          const smooth = [];
          for (let j = 0; j < chain.length; j += 2) {
            const i = chain[j],
              a = chain[j - 1] ?? i,
              b = chain[j + 1] ?? i;
            for (let m = 0; m < 3; m++)
              pts[i + m] = (pts[a + m] + 2 * pts[i + m] + pts[b + m]) * 0.25;
            smooth.push(i);
          }
          strands.push({ axis, chain: smooth });
        }
      }
    }
  }
  // Smooth independent changes of viewpoint, breathing and cortical activity.
  const rand = (a, b) => a + Math.random() * (b - a);
  function drift(value, range) {
    let from = value,
      to = range(),
      start = 0,
      duration = rand(3, 6);
    return (time) => {
      if (time >= start + duration) {
        from = to;
        to = range();
        start = time;
        duration = rand(3, 7);
      }
      const u = (time - start) / duration;
      return from + (to - from) * u * u * (3 - 2 * u);
    };
  }
  // Wander between independent, randomly sampled cortex anchors in model space.
  const walkers = new WeakMap();
  function anchor(previous) {
    let i;
    for (let k = 0; k < 16; k++) {
      i = 3 * Math.floor(Math.random() * n);
      if (previous === undefined) break;
      const d = Math.hypot(
        pts[i] - pts[previous],
        pts[i + 1] - pts[previous + 1],
        pts[i + 2] - pts[previous + 2],
      );
      if (d > 38 && d < 138) break;
    }
    return i;
  }
  function wander(node, dt, on, projectAnchor) {
    let p = walkers.get(node);
    if (!p) {
      const a = anchor(),
        b = anchor(a);
      p = {
        a,
        b,
        d: anchor(b),
        u: Math.random(),
        speed: rand(19, 44),
        target: rand(16, 54),
        trail: [],
      };
      walkers.set(node, p);
    }
    p.speed += (p.target - p.speed) * (1 - Math.exp(-dt * 1.6));
    // Match speed across adjacent quadratic segments, including tight turns.
    let distance = 0;
    for (let k = 0; k < 3; k++) {
      const velocity =
        (1 - p.u) * (pts[p.b + k] - pts[p.a + k]) + p.u * (pts[p.d + k] - pts[p.b + k]);
      distance += velocity * velocity;
    }
    p.u += (dt * p.speed * (on ? 1.35 : 1)) / Math.max(28, Math.sqrt(distance));
    if (p.u >= 1) {
      p.u--;
      p.a = p.b;
      p.b = p.d;
      p.d = anchor(p.b);
      p.target = rand(16, 54);
    }
    const u = p.u,
      l = 0.5 * (1 - u) ** 2,
      r = 0.5 * u * u;
    if (dt || !p.trail.length) p.trail.push({ a: p.a, b: p.b, d: p.d, l, r, time: t });
    while (p.trail.length > 1 && t - p.trail[0].time > 0.48) p.trail.shift();
    if (p.lastAnchor !== p.d) {
      p.lastAnchor = p.d;
      p.extra = [...new Set(p.trail.flatMap((q) => [q.a, q.b, q.d]))].filter(
        (i) => !visible.has(i),
      );
    }
    for (const i of p.extra) projectAnchor(i);
    return p.trail.map((q) => {
      const at = (k) => v[q.a + k] * q.l + v[q.b + k] * (1 - q.l - q.r) + v[q.d + k] * q.r;
      return [at(0), at(1), at(2), 1 - (t - q.time) / 0.48];
    });
  }
  const turn = drift(1.16, () => rand(0.48, 2.1)),
    tilt = drift(0.38, () => rand(0.08, 0.72)),
    roll = drift(0, () => rand(-0.18, 0.18));
  const waves = [],
    heat = new Float32Array(n),
    phase = rand(0, 6.28);
  let nextWave = 0,
    energy = 0,
    flow = 0;
  for (const strand of strands) {
    strand.phase = rand(0, 6.28);
    strand.speed = rand(0.65, 1.45) * (Math.random() < 0.5 ? -1 : 1);
  }
  let t = 0,
    last = 0,
    drag = 0,
    origin = null,
    offset = 0;
  surface.style.pointerEvents = 'auto';
  surface.style.touchAction = 'pan-y';
  surface.style.cursor = 'grab';
  surface.onpointerdown = (e) => {
    surface.setPointerCapture(e.pointerId);
    origin = e.clientX;
    offset = drag;
  };
  surface.onpointermove = (e) => {
    if (origin !== null) drag = offset + (e.clientX - origin) * 0.012;
  };
  surface.onlostpointercapture = () => (origin = null);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Project only vertices actually used by the splines and wandering agents.
  const visible = new Set(strands.flatMap((s) => s.chain));
  const points = Int32Array.from(visible);
  let slow = 0,
    detail = 2,
    frames = 0;
  function render(now) {
    if (!surface.isConnected) return;
    frameId = requestAnimationFrame(render);
    const busy = surface.dataset.busy === 'yes';
    if (
      document.hidden ||
      !surface.clientWidth ||
      now - last < (reduced.matches && origin === null ? 500 : 15)
    )
      return;
    if (!reduced.matches && last && now - last < 150) {
      slow += now - last > 28 ? 1 : 0;
      if (++frames === 90) {
        if (slow > 35 && detail > 0) detail--;
        else if (slow < 3 && detail < 2) detail++;
        frames = slow = 0;
      }
    }
    const dt = reduced.matches ? 0 : Math.min(now - last, 100) * 0.001;
    t += dt;
    energy += ((busy ? 1 : 0) - energy) * (1 - Math.exp(-dt * 2));
    flow += dt * (1 + energy * 0.8);
    if (t >= nextWave) {
      const i = 3 * Math.floor(Math.random() * n);
      waves.push({ i, born: t - (t === 0 ? 0.85 : 0), speed: rand(42, 65), width: rand(19, 31) });
      nextWave = t + rand(1.35, 2.65) / (1 + energy);
    }
    while (waves.length && (t - waves[0].born) * waves[0].speed > 250) waves.shift();
    last = now;
    const w = surface.clientWidth,
      h = surface.clientHeight,
      dpi = Math.min(devicePixelRatio, 1.5, Math.sqrt((1250000 + detail * 480000) / (w * h)));
    if (surface.width !== Math.round(w * dpi) || surface.height !== Math.round(h * dpi)) {
      surface.width = Math.round(w * dpi);
      surface.height = Math.round(h * dpi);
    }
    c.setTransform(dpi, 0, 0, dpi, 0, 0);
    c.clearRect(0, 0, w, h);
    c.translate(w / 2, h * 0.48);
    const R = Math.min(w * 0.306, h * 0.343),
      a = turn(t) + drag + 0.15 * Math.sin(0.63 * t + phase),
      b = tilt(t) + 0.055 * Math.sin(0.84 * t),
      ca = Math.cos(a),
      sa = Math.sin(a),
      cb = Math.cos(b),
      sb = Math.sin(b);
    function light(x, y, r, color, alpha) {
      const f = c.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, color);
      f.addColorStop(1, color + '00');
      c.globalAlpha = alpha;
      c.fillStyle = f;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const bank = roll(t) + 0.035 * Math.sin(t * 0.78);
    c.save();
    c.rotate(bank);
    light(0, 0, R * 1.45, '#074493', 0.44);
    light(-0.38 * R, 0.2 * R, R * 0.94, '#392082', 0.24);
    const breath = 0.024 * Math.sin(1.68 * flow + phase) + 0.014 * Math.sin(0.83 * t);
    c.globalCompositeOperation = 'lighter';
    function project(i) {
      const X = pts[i],
        Y = pts[i + 1],
        Z = pts[i + 2];
      let pulse = 0;
      for (const wave of waves) {
        const j = wave.i,
          d = Math.sqrt((X - pts[j]) ** 2 + (Y - pts[j + 1]) ** 2 + (Z - pts[j + 2]) ** 2);
        const age = t - wave.born,
          u = (d - age * wave.speed) / wave.width;
        if (Math.abs(u) < 1) pulse = Math.max(pulse, (1 - u * u) ** 2 * Math.min(1, age * 3));
      }
      heat[i / 3] = pulse;
      const swell = 1 + breath + pulse * (0.041 + 0.015 * energy),
        twist = Math.sin(Z * 0.038 + flow * 0.98 + phase);
      const x = X * swell + twist * Y * 0.047,
        y = Y * swell - twist * X * 0.047,
        z = Z * swell + 2.7 * Math.sin(Y * 0.052 + flow * 1.23);
      const dx = x * ca - y * sa,
        dy = x * sa + y * ca,
        depth = dy * cb + z * sb;
      const scale = R / (90 - depth * 0.095);
      v[i] = dx * scale;
      v[i + 1] = (dy * sb - z * cb) * scale;
      v[i + 2] = depth;
    }
    for (const i of points) project(i);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const layers = Array.from({ length: 8 }, () => new Path2D()),
      rays = [];
    const halos = Array.from({ length: 6 }, () => new Path2D());
    for (const { axis, chain, phase: seed, speed } of strands) {
      if (axis === 0 && detail < 2 && seed > detail * 2.7 + 0.8) continue;
      let depth = 0,
        glow = 0;
      for (const i of chain) {
        depth += v[i + 2];
        glow += heat[i / 3];
      }
      glow /= chain.length;
      const layer = Math.max(0, Math.min(3, Math.floor(depth / chain.length / 30 + 2)));
      if (layer === 0 && detail < 2) continue;
      const front = Math.max(0, Math.min(1, (depth / chain.length + 9) / 50));
      const spark = Math.max(0, Math.sin(seed + flow * speed)) ** 6;
      const lit = front * glow > 0.055,
        ray = front * spark > 0.095 && chain.length > 9;
      const base = layers[layer + (axis === 0 ? 4 : 0)];
      const line = lit || ray ? new Path2D() : base,
        start = chain[0];
      line.moveTo(v[start], v[start + 1]);
      for (let j = 1; j < chain.length - 1; j++) {
        const i = chain[j],
          k = chain[j + 1];
        line.quadraticCurveTo(v[i], v[i + 1], (v[i] + v[k]) * 0.5, (v[i + 1] + v[k + 1]) * 0.5);
      }
      if (line !== base) base.addPath(line);
      if (lit) halos[(speed > 0 ? 0 : 3) + Math.min(2, Math.floor(front * glow * 3))].addPath(line);
      if (ray) rays.push({ line, front, spark, seed, speed });
    }
    layers.forEach((path, i) => {
      c.strokeStyle = i >= 4 ? '#787bff' : i === 3 ? '#57ceff' : '#308aff';
      c.lineWidth = Math.max(0.6, R * 0.0037);
      c.globalAlpha = [0.055, 0.105, 0.23, 0.49][i % 4] * (i >= 4 ? 0.54 : 1);
      c.stroke(path);
    });
    halos.forEach((path, i) => {
      c.strokeStyle = i < 3 ? '#62eaff' : '#908aff';
      const level = [0.16, 0.47, 0.81][i % 3];
      if (detail) {
        c.globalAlpha = level * 0.105;
        c.lineWidth = R * 0.026;
        c.stroke(path);
      }
      c.globalAlpha = level * 0.72;
      c.lineWidth = R * 0.005;
      c.stroke(path);
    });
    for (const { line, front, spark, seed, speed } of rays) {
      c.lineDashOffset = -flow * speed * R * 0.32 - seed * R;
      c.strokeStyle = speed > 0 ? '#9dfff6' : '#b8caff';
      for (let k = 0; k < 3; k++) {
        const length = [0.19, 0.1, 0.041][k] * R;
        c.setLineDash([length, R * 0.91 - length]);
        c.lineWidth = [0.018, 0.008, 0.004][k] * R;
        c.globalAlpha = front * spark * [0.11, 0.42, 0.94][k];
        c.stroke(line);
      }
      c.setLineDash([]);
      c.lineDashOffset = 0;
    }
    c.restore();
    c.globalCompositeOperation = 'lighter';
    const agents = surface.parentNode.querySelectorAll('button');
    agents.forEach((node, i) => {
      const on = node.classList.contains('working'),
        color = node.style.getPropertyValue('--c');
      const X = (parseFloat(node.style.left) - 50) * w * 0.007,
        Y = (parseFloat(node.style.top) - 48) * h * 0.01;
      const trail = wander(node, dt, on, project);
      const [px, py, depth] = trail.at(-1),
        near = Math.max(0.56, Math.min(1.1, 0.86 + depth / 205));
      const x = px * Math.cos(bank) - py * Math.sin(bank),
        y = px * Math.sin(bank) + py * Math.cos(bank);
      c.globalCompositeOperation = 'source-over';
      light(x, y, 15, '#02091c', 0.94);
      c.save();
      c.rotate(bank);
      c.lineCap = 'round';
      c.strokeStyle = color;
      for (let j = 1; j < trail.length; j++) {
        const [tx, ty, , fade] = trail[j];
        c.globalAlpha = fade * near * 0.95;
        c.lineWidth = fade * (on ? 3.2 : 2.25);
        c.beginPath();
        c.moveTo(trail[j - 1][0], trail[j - 1][1]);
        c.lineTo(tx, ty);
        c.stroke();
      }
      c.restore();
      if (document.body.classList.contains('agentsOn')) {
        c.strokeStyle = color;
        c.globalAlpha = on ? 0.8 : 0.38;
        c.lineWidth = on ? 1.25 : 0.75;
        c.beginPath();
        c.moveTo(X, Y);
        c.bezierCurveTo(X * 0.7, Y, x, y * 0.7, x, y);
        c.stroke();
      }
      const size = 2.4 * (0.65 + 0.35 * near);
      c.globalCompositeOperation = 'lighter';
      light(x, y, size * (on ? 10 : 6), color, 0.62 * near);
      light(x, y, size * 2.8, color, 0.95 * near);
      c.globalAlpha = near;
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(x, y, size, 0, Math.PI * 2);
      c.fill();
    });
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }
  cancelAnimationFrame(frameId);
  frameId = requestAnimationFrame(render);
}
function galaxyScene(surface) {
  const g = surface.getContext('2d'),
    tau = 2 * Math.PI,
    reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let seed = 8143,
    last = 0,
    time = 0;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const noise = () => rand() + rand() + rand() - 1.5;
  function sheet(n) {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    return c;
  }
  function mist(c, x, y, r, color, alpha) {
    const grad = c.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(0.38, color + '72');
    grad.addColorStop(1, color + '00');
    c.globalAlpha = alpha;
    c.fillStyle = grad;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // Build a clumpy logarithmic spiral once, then project its disc at an inclination.
  const disk = sheet(1500),
    d = disk.getContext('2d');
  d.translate(750, 750);
  d.globalCompositeOperation = 'lighter';
  const palette = ['#ffe2cd', '#ff789a', '#cb6bde', '#776bf5', '#419aff', '#286cda'];
  for (let i = 0; i < 3500; i++) {
    const r = 0.064 + 0.936 * Math.pow(rand(), 0.75),
      a = (i % 2) * Math.PI + 5.25 * Math.log(0.25 + r) + noise() * 0.26 + (i % 7 === 0 ? 1.35 : 0);
    const dist = r * 655 + noise() * 62,
      x = dist * Math.cos(a),
      y = dist * Math.sin(a);
    const color = palette[Math.min(5, Math.floor(Math.max(0, r * 6 + noise() * 1.5)))];
    mist(d, x, y, 18 + rand() * 100, color, 0.018 * (1 - r * r) * Math.min(1, r * 2.7));
    for (let k = 0; k < 8; k++) {
      let ox = x + noise() * 60,
        oy = y + noise() * 60;
      mist(d, ox, oy, 4 + rand() * 25, color, 0.045 * (1 - r) * Math.min(1, r * 3.4));
      d.fillStyle = rand() < 0.52 ? '#c3dfff' : '#ffe6ee';
      d.globalAlpha = rand() * 0.54 * (1 - r * r);
      const size = 0.6 + rand() ** 5 * 3;
      d.fillRect(ox, oy, size, size);
    }
  }
  mist(d, 0, 0, 300, '#ffb9ad', 0.45);
  mist(d, 0, 0, 132, '#fff2eb', 0.95);
  const stars = Array.from({ length: 1250 }, () => [
    rand() - 0.5,
    rand() - 0.5,
    rand() ** 5,
    rand() * tau,
  ]);
  const orbit = Array.from({ length: 1100 }, () => [rand() * tau, rand(), noise(), rand()]);
  function render(now) {
    if (!surface.isConnected) return;
    frameId = requestAnimationFrame(render);
    const busy = surface.dataset.busy === 'yes';
    if (document.hidden || now - last < (reduce.matches ? 500 : 30) || !surface.clientWidth) return;
    if (!reduce.matches) time += Math.min(100, now - last) / 1000;
    last = now;
    const w = surface.clientWidth,
      h = surface.clientHeight,
      scale = Math.min(devicePixelRatio, 1.65),
      R = Math.min(w * 0.82, h * 0.93);
    if (surface.width !== Math.round(w * scale) || surface.height !== Math.round(h * scale)) {
      surface.width = Math.round(w * scale);
      surface.height = Math.round(h * scale);
    }
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, w, h);
    g.translate(w * 0.5, h * 0.48);
    g.globalCompositeOperation = 'lighter';
    g.save();
    g.rotate(0.15);
    g.scale(1, 0.46);
    g.rotate(time * 0.036);
    g.imageSmoothingQuality = 'medium';
    g.globalAlpha = 1;
    g.drawImage(disk, -R, -R, 2 * R, 2 * R);
    g.restore();
    mist(g, 0, 0, R * 0.36, '#ffb5ce', 0.35);
    mist(g, 0, 0, R * 0.14, '#fff6ed', 0.55);
    g.save();
    g.rotate(0.15);
    for (const [a, r, z, l] of orbit) {
      const angle = a + (time * 0.09) / (0.35 + r);
      const x = Math.cos(angle) * r * R * 0.83,
        y = Math.sin(angle) * r * R * 0.36 + z * R * 0.13 * (1 - r);
      g.fillStyle = '#ffefff';
      g.globalAlpha = l * 0.74;
      g.fillRect(x, y, 1.3, 1.3);
    }
    g.restore();
    for (const [x, y, l, a] of stars) {
      const X = x * w,
        Y = (y + 0.02) * h,
        S = 0.45 + 1.35 * l;
      g.globalAlpha = (0.58 + 0.35 * Math.sin(a + time)) * Math.min(1, 0.48 + l);
      g.fillStyle = '#deedff';
      g.fillRect(X, Y, S, S);
      if (l > 0.978) {
        mist(g, X, Y, 15, '#8dc1ff', 0.52);
        g.fillStyle = '#efffff';
        g.globalAlpha = 0.6;
        g.fillRect(X - 7, Y, 15, 0.7);
        g.fillRect(X, Y - 7, 0.7, 15);
        g.fillRect(X - 1, Y - 1, 3, 3);
      }
    }
    surface.parentNode.querySelectorAll('button').forEach((b, i) => {
      const active = b.classList.contains('working'),
        chosen = b.classList.contains('selected');
      if (!active && !chosen) return;
      const color = b.style.getPropertyValue('--c'),
        x = ((parseFloat(b.style.left) - 50) * w) / 100,
        y = ((parseFloat(b.style.top) - 48) * h) / 100;
      const ex = x * 0.68,
        ey = y + (y === 0 ? -0.045 * h : 0),
        cx = ex * 0.73,
        cy = ey * 0.05 + ex * 0.34;
      g.strokeStyle = color;
      g.lineWidth = 0.9;
      g.globalAlpha = active ? 0.54 : 0.22;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(cx, cy, ex, ey);
      g.stroke();
      mist(g, ex, ey, 17, color, 0.78);
      g.fillStyle = 'white';
      g.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      if (active)
        for (let k = 0; k < 3; k++) {
          const t = (time * 0.48 + k / 3) % 1;
          mist(
            g,
            2 * (1 - t) * t * cx + t * t * ex,
            2 * (1 - t) * t * cy + t * t * ey,
            6,
            color,
            1,
          );
        }
    });
  }
  cancelAnimationFrame(frameId);
  frameId = requestAnimationFrame(render);
}
let stationMode = localStorage.getItem('universe-scene') !== 'fleet';
$('#viewSwitch').onclick = () => {
  if (brain) {
    brain = false;
  } else if (hud) {
    hud = false;
    stationMode = true;
  } else if (stationMode) {
    stationMode = false;
  } else {
    hud = true;
    brain = true;
  }
  localStorage.setItem('universe-view', brain ? 'brain' : hud ? 'galaxy' : 'classic');
  localStorage.setItem('universe-scene', stationMode ? 'station' : 'fleet');
  rotation = 0;
  draw();
};
function stationCore() {
  return '<div class="hub"><svg viewBox="0 0 240 200"><ellipse cx="120" cy="130" rx="113" ry="55" fill="#121c39" stroke="#748bb2" stroke-width="3"/><ellipse cx="120" cy="116" rx="114" ry="54" fill="#343f67" stroke="#a1bbec" stroke-width="2"/><ellipse cx="120" cy="116" rx="98" ry="44" stroke="#8edfff" stroke-dasharray="10 5" stroke-width="4" fill="#0c1935"/><ellipse cx="120" cy="116" rx="77" ry="34" stroke="#547cd8" stroke-width="8" fill="#213464"/><ellipse cx="120" cy="114" rx="56" ry="23" fill="#66d6ff" opacity=".48"/><path d="M66 112L76 54H164L174 112" fill="#57ceff" opacity=".12"/><text x="120" y="169" text-anchor="middle">NEXUS</text></svg><div class="world"></div></div>';
}
function workstation(i) {
  const badges = [
    'M94 42l-3-8 7 4 5-7 5 7 7-4-3 8Z',
    'M98 41v-6h10v6',
    'M95 41l8-8 8 8',
    'M97 41q5-14 12 0',
    'M93 41v-4h20v4',
    'M100 42v-8h6v8',
  ];
  const screens = [
    'M145 83l8-7 6 4 9-10',
    'M145 71h20m-20 5h14m-14 5h19',
    'M150 72l-5 5 5 5m12-10 5 5-5 5m-5-12-3 14',
    'M144 82l8-10 6 8 5-5 6 7',
    'M150 77l5 5 10-12',
    'M144 82v-6m6 6V71m6 11v-8m6 8V69',
  ];
  return (
    '<svg class="deck" aria-hidden="true" viewBox="0 0 240 185">' +
    '<path d="M12 95L73 59H166L228 95V118L164 157H77L12 118Z" fill="#10192e" stroke="#586b90" stroke-width="2"/>' +
    '<path d="M14 109L78 148H163L226 109" stroke="currentColor" stroke-width="3" fill="none"/>' +
    '<path d="M12 96L78 57H162L228 96L163 137H77Z" fill="#47577a" stroke="#9babd0" stroke-width="2"/>' +
    '<path d="M25 96L80 64H161L215 96L160 130H80Z" fill="#253454" stroke="currentColor"/>' +
    '<path d="M25 96L80 64H161L215 96L160 130H80Z" fill="currentColor" opacity=".14"/>' +
    '<path d="M53 80l80 50m-28-66 87 48M56 115l82-51m-36 66 84-52" stroke="#bce2ff" opacity=".18"/>' +
    '<path d="M26 94V70l53-31h81l53 31v24l-53-30H79Z" fill="#151f39" stroke="#667ea6" stroke-width="2"/>' +
    '<path d="M29 73l51-30h80l50 30" fill="none" stroke="currentColor" stroke-width="3"/>' +
    '<path d="M35 81l31-18m106-5 30 18" stroke="#7894c4" stroke-width="5" stroke-dasharray="4 3"/>' +
    '<ellipse cx="118" cy="100" rx="55" ry="14" fill="#0b1329" opacity=".6"/>' +
    '<g class="person"><g class="suit"><ellipse cx="103" cy="99" rx="21" ry="5" fill="#030d22" opacity=".65"/>' +
    '<path d="M94 86v9h-5m23-9v9h5" stroke="#c5d3f0" stroke-width="10" stroke-linecap="round"/>' +
    '<rect x="83" y="62" width="40" height="28" rx="10" fill="#7586a4" stroke="#122441" stroke-width="2"/>' +
    '<rect x="87" y="64" width="32" height="26" rx="9" fill="#f3f6ff"/><path d="M88 81h30" stroke="currentColor" stroke-width="6"/>' +
    '<g class="helmet"><rect x="75" y="37" width="56" height="36" rx="17" fill="#9baac9" stroke="#18284a" stroke-width="2"/><rect x="76" y="34" width="54" height="35" rx="16" fill="#f4f9ff"/>' +
    '<rect x="81" y="41" width="45" height="25" rx="12" fill="#0c1830" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M87 52q3-9 17-7" stroke="#aecaff" stroke-width="2" fill="none" opacity=".55"/><path d="M98 52v6m14-6v6" stroke="currentColor" stroke-linecap="round" stroke-width="4"/>' +
    '<path d="' +
    badges[i % 6] +
    '" fill="currentColor" stroke="#475273"/><path d="M76 48v10m54-10v10" stroke="currentColor" stroke-width="6"/></g>' +
    '<circle class="glove" cx="85" cy="83" r="6" fill="#e1edff"/><circle class="glove alt" cx="121" cy="83" r="6" fill="#e1edff"/></g></g>' +
    '<path d="M99 100v14l38 13 44-21V93Z" fill="#111d39" stroke="#6b80a6"/><path d="M96 98l37-17 52 11-48 24Z" fill="#8095ba" stroke="#bdcff1"/>' +
    '<path d="M113 98l16-7 16 4-16 8Z" fill="#101d32" stroke="currentColor"/><path d="M156 85v10m-9 1h16" stroke="#273459" stroke-width="4"/>' +
    '<rect x="137" y="63" width="39" height="26" rx="4" fill="#101a30" stroke="#a2bbdd" stroke-width="2"/><g class="screen" stroke="currentColor" fill="none" stroke-width="2"><path d="' +
    screens[i % 6] +
    '"/><path class="scan" d="M141 66h31" opacity=".4"/></g>' +
    '<path d="M55 92h15v12H55Z" fill="#354569" stroke="#9cb1d5"/><path d="M55 95h15" stroke="currentColor" stroke-width="3"/></svg>'
  );
}
function craft(i) {
  const wing = [
    'M47 29L12 57 5 83 42 70Z',
    'M43 32L8 16 19 67 42 78Z',
    'M44 23L21 45 4 46 12 70 40 67Z',
    'M42 43L9 29 5 54 39 76Z',
    'M44 18L13 43 7 75 40 57Z',
    'M39 34L22 20 9 78 40 70Z',
  ][i % 6];
  const side =
    '<path d="' +
    wing +
    '" fill="#8099c4" stroke="#d7eaff" stroke-width="1.4"/><path d="M37 46L18 55 15 67 40 59Z" fill="currentColor"/><path d="M22 40l6-10 5 10v32H22Z" fill="#263859" stroke="#acc5ed"/><path class="engine" d="M23 73h9l-5 14Z"/>';
  return (
    '<div class="craft" aria-hidden="true"><svg viewBox="0 0 100 100" style="color:var(--c)">' +
    side +
    '<g transform="translate(100 0) scale(-1 1)">' +
    side +
    '</g><path class="engine" d="M42 74h16l-8 22Z"/><path d="M50 6Q30 34 36 66L42 78H58L64 66Q70 34 50 6" fill="#d9e7ff"/><path d="M50 6V78H58L64 66Q70 34 50 6" fill="#7893be"/><path d="M50 20Q38 32 41 49L50 54 59 49Q62 32 50 20" fill="#101931" stroke="#e0faff"/><path d="M50 25L44 39 50 45 56 39Z" fill="currentColor"/><path d="M43 61h14m-13 6h12" stroke="#263c67" stroke-width="3"/></svg></div>'
  );
}
function sky() {
  let c = $('canvas'),
    g = c.getContext('2d');
  c.width = c.parentElement.clientWidth;
  c.height = c.parentElement.clientHeight;
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 76; i++) {
    const u = i / 76,
      x = c.width * u,
      y = c.height * (0.84 - 0.68 * u + 0.13 * Math.sin(i * 12)),
      r = Math.max(1, c.width * 0.18);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, i % 3 ? '#573ec50e' : '#167eb719');
    grad.addColorStop(1, '#00000000');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = 'rgba(204,222,255,' + Math.random() ** 3 + ')';
    let d = Math.random() * 1.7;
    g.fillRect(Math.random() * c.width, Math.random() * c.height, d, d);
  }
}
sky();
onresize = sky;
let ready = false;
let jobs = [],
  team = [],
  models = [],
  busy = [],
  id = '',
  index = 0,
  previous = '',
  roles = [],
  sending = false;
const url = location.pathname,
  colors = [
    '#66eddf',
    '#b19aff',
    '#739eff',
    '#ff9cc5',
    '#ffc977',
    '#92dfff',
    '#da94ff',
    '#79eba8',
    '#f89973',
    '#89a3ff',
  ];
const job = () => jobs.find((j) => j.id === id),
  agents = () => job()?.team || team;
function options() {
  return models
    .map(
      (m, i) =>
        '<option value="' +
        i +
        '">' +
        esc(
          m.startsWith('gpt-')
            ? m
                .replace('gpt-', 'GPT ')
                .replace('-', ' · ')
                .replace(/(terra|sol|astra|luna)/, (v) => v[0].toUpperCase() + v.slice(1)) +
                '  /  ChatGPT'
            : m,
        ) +
        '</option>',
    )
    .join('');
}
let demoStart = 0,
  rotation = 0;
function demo() {
  if (!demoStart) return;
  let elapsed = (Date.now() - demoStart) / 1000,
    phase = Math.floor(elapsed / 4);
  if (phase > 4) {
    demoStart = 0;
    $('#demo').textContent = '▷ Voorbeeld';
    draw();
    return;
  }
  draw();
  setTimeout(demo, 500);
}
$('#demo').onclick = () => {
  if (demoStart) {
    demoStart = 0;
    $('#demo').textContent = '▷ Voorbeeld';
    draw();
    return;
  }
  if (id) choose('');
  demoStart = Date.now();
  $('#demo').textContent = '■ Stop demo';
  demo();
};
for (let side of ['left', 'right'])
  $('#' + side).onclick = () => {
    rotation += ((side === 'left' ? -1 : 1) * Math.PI * 2) / roster(job()).length;
    draw();
  };
let bin = [],
  waiting = [],
  pausedQueues = [],
  idle = null;
function roster(j) {
  if (!j) return team;
  const core = (rootJob(rootOf(j))?.team || []).map((t) => [t.name, t.role]);
  const roster = [];
  for (const [name, role] of [...core, ...roles]) {
    if (roster.some((x) => x.name === name)) continue;
    const i = j.team.findIndex((x) => x.name === name);
    if (i >= 0 && !j.empty) roster.push({ ...j.team[i], slot: i });
    else roster.push({ name, role, state: 'Stand-by', model: '', slot: -1 });
  }
  const missing = j.team
    .map((a, i) => ({ ...a, slot: i }))
    .filter((a) => !roster.some((x) => x.slot === a.slot) && !j.empty);
  return [...roster.filter((x) => x.slot >= 0), ...missing, ...roster.filter((x) => x.slot < 0)]
    .slice(0, 10)
    .sort(
      (a, b) =>
        [...new Set([...core, ...roles].map((x) => x[0]))].indexOf(a.name) -
        [...new Set([...core, ...roles].map((x) => x[0]))].indexOf(b.name),
    );
}
function formatAnswer(text) {
  return esc(text)
    .split('```')
    .map((s, i) =>
      i % 2
        ? '<pre><code>' + s.replace(/^[\w-]*\n/, '') + '</code></pre>'
        : s
            .replace(/^#{1,4} (.+)$/gm, '<b>$1</b>')
            .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
            .replace(/`([^`\n]+)`/g, '<code>$1</code>')
            .replace(
              /\[([^\]\n]+)\]\((https?:\/\/[^\s"<>')]+)\)/g,
              '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
            ),
    )
    .join('');
}
function panelExtras() {
  const r = rootOf(job()),
    tasks = waiting.filter((x) => x.root === r),
    halt = pausedQueues.includes(r);
  $('#binCount').textContent = 'Prullenbak · ' + bin.length;
  $('#binItems').innerHTML =
    bin
      .map((b) => '<button data-restore="' + b.id + '">↶ ' + esc(b.title) + '</button>')
      .join('') || '<small>Leeg</small>';
  document.querySelectorAll('[data-restore]').forEach(
    (b) =>
      (b.onclick = async () => {
        await action({ op: 'restore', id: b.dataset.restore });
        choose(threadJobs(b.dataset.restore)[0]?.id || '');
      }),
  );
  const key = JSON.stringify([r, tasks, halt]);
  if ($('#pendingQueue').dataset.key !== key) {
    $('#pendingQueue').dataset.key = key;
    $('#pendingQueue').innerHTML = tasks.length
      ? '<details><summary>' +
        tasks.length +
        ' in wachtrij · ' +
        (halt ? 'gepauzeerd' : 'op volgorde') +
        '</summary><button id="holdQ">' +
        (halt ? 'Wachtrij hervatten' : 'Pauzeer na huidige opdracht') +
        '</button>' +
        tasks
          .map(
            (x) =>
              '<details><summary>' +
              esc(x.task.split('\n')[0]) +
              '</summary><p>' +
              esc(x.task) +
              '</p><button data-unqueue="' +
              x.key +
              '">Uit wachtrij halen</button></details>',
          )
          .join('') +
        '</details>'
      : '';
    if ($('#holdQ'))
      $('#holdQ').onclick = () => action({ op: halt ? 'continueQueue' : 'holdQueue', id: r });
    document
      .querySelectorAll('[data-unqueue]')
      .forEach((b) => (b.onclick = () => action({ op: 'dequeue', key: b.dataset.unqueue, id: r })));
  }
}
$('#trash').onclick = async () => {
  let r = focused;
  if (
    await decision(
      'trash',
      rootJob(r)?.standalone ? 'Chat verwijderen?' : 'Project verwijderen?',
      '“' + projectName(r) + '” naar de prullenbak verplaatsen? Je kunt dit later herstellen.',
      'Verplaatsen',
    )
  ) {
    await action({ op: 'trash', id: r });
    if (!rootJob(r)) choose(jobs[0]?.id || '');
  }
};
$('#newBlank').onclick = async () => {
  const task = $('#blankName').value.trim();
  if (task) {
    await action({ op: 'create', task });
    $('#blankName').value = '';
  } else $('#blankName').focus();
};
$('#blankName').onkeydown = (e) => {
  if (e.key === 'Enter') $('#newBlank').click();
};
$('#wide').onclick = () => {
  document.body.classList.toggle('wide');
  sky();
  draw();
};
$('#queueMsg').onclick = async () => {
  const r = focused,
    task = $('#message').value.trim();
  if (!task) return $('#message').focus();
  if (staged(r).length) {
    $('#chatNotice').textContent = 'Stuur bijlagen zodra de huidige opdracht is afgerond.';
    return;
  }
  cancelVoice();
  $('#queueMsg').disabled = true;
  try {
    const build = wantsChanges(task);
    if (!(await projectDesk.permission(r, build)) || focused !== r) return;
    const res = await fetch(url + '/action', {
      method: 'POST',
      body: JSON.stringify({
        op: 'enqueue',
        id: r,
        items: [task],
        build,
        approved: build,
        ...projectDesk.selected(r),
      }),
    });
    if (!res.ok) throw Error(await res.json());
    projectDesk.reset(r);
    if (focused === r && $('#message').value.trim() === task) {
      $('#message').value = '';
      sessionStorage.removeItem(draftKey(r));
    }
    await load();
  } catch (e) {
    $('#msg').textContent = e.message;
  } finally {
    $('#queueMsg').disabled = false;
  }
};
$('#chatStop').onclick = async () => {
  const target = id;
  if (
    await decision(
      'chatStop',
      'Opdracht stoppen?',
      'De wachtrij wacht daarna op je beslissing.',
      'Stoppen',
    )
  )
    action({ op: 'stop', id: target });
};
$('#message').addEventListener('input', () => {
  let m = $('#message');
  m.style.height = 'auto';
  m.style.height = Math.min(170, m.scrollHeight + 3) + 'px';
});
function glow() {
  const box = $('#dust');
  for (let i = 0; i < 34; i++) {
    const dot = document.createElement('i');
    dot.style.cssText =
      'top:' +
      Math.random() * 100 +
      '%;left:' +
      Math.random() * 100 +
      '%;animation-delay:-' +
      Math.random() * 12 +
      's;animation-duration:' +
      (3 + Math.random() * 8) +
      's';
    box.append(dot);
  }
}
glow();

function draw() {
  showRouting();
  if (document.body.classList.contains('atlasMode')) return;
  let j = job(),
    t = roster(j),
    phase = Math.floor((Date.now() - demoStart) / 4000);
  if (j && demoStart) {
    demoStart = 0;
    $('#demo').textContent = '▷ Voorbeeld';
  }
  let state = t.map((a, i) => {
    let n = i === 0 ? 0 : i === t.length - 1 ? 3 : a.name === 'Tester' ? 2 : 1;
    return demoStart ? (phase > n ? 'Klaar' : phase === n ? 'Bezig' : 'Wacht') : a.state;
  });
  let active = state.filter((x) => x === 'Bezig').length;
  $('#stage').textContent =
    j || demoStart
      ? (demoStart ? 'DEMO' : j.state.toUpperCase()) +
        '  ·  ' +
        active +
        ' ACTIEF  ·  ' +
        state.filter((x) => x === 'Stand-by').length +
        ' STAND-BY  ·  ' +
        state.filter((x) => x === 'Klaar').length +
        ' KLAAR'
      : t.length + ' AGENTS   ·   KIES JE TEAM';
  let map = $('#map'),
    w = map.clientWidth,
    h = map.clientHeight;
  $('#viewSwitch').textContent = brain
    ? 'Brein'
    : hud
      ? 'Galaxy'
      : stationMode
        ? 'Station'
        : 'Vloot';
  $('#viewSwitch').setAttribute(
    'aria-label',
    brain
      ? 'Toon galaxy'
      : hud
        ? 'Toon ruimtestation'
        : stationMode
          ? 'Toon ruimteschepen'
          : 'Toon galaxy',
  );
  map.classList.toggle('crowded', t.length > 6);
  document.body.classList.toggle('telemetry', hud);
  if (
    map.querySelectorAll('button').length !== t.length ||
    map.classList.contains('brain') !== brain ||
    map.classList.contains('hud') !== hud ||
    (!hud && map.classList.contains('station') !== stationMode)
  ) {
    map.classList.toggle('hud', hud);
    map.classList.toggle('brain', brain);
    if (hud) {
      map.classList.remove('station');
      map.innerHTML =
        '<canvas aria-hidden="true"></canvas>' +
        t
          .map(
            (a, i) =>
              '<div class="wire"></div><button class="planet"><span><em>' +
              String(i + 1).padStart(2, '0') +
              '</em><b></b><small></small></span></button>',
          )
          .join('');
      (brain ? brainScene : galaxyScene)(map.querySelector('canvas'));
    } else {
      map.classList.toggle('station', stationMode);
      map.innerHTML =
        (stationMode
          ? stationCore()
          : [51, 76, 92]
              .map((w) => '<div class="orbit" style="width:' + w + '%;height:' + w + '%"></div>')
              .join('') + '<div class="world"></div>') +
        t
          .map(
            (a, i) =>
              '<div class="wire"></div><button class="planet" style="--delay:-' +
              i * 1.35 +
              's">' +
              (stationMode ? workstation(i) : craft(i)) +
              '<span><b></b><small></small></span></button>',
          )
          .join('');
    }
  }
  if (hud) map.querySelector('canvas').dataset.busy = active ? 'yes' : 'no';
  let wires = map.querySelectorAll('.wire');
  map.querySelectorAll('button').forEach((b, i) => {
    let a = t[i],
      s = state[i],
      angle =
        (i * Math.PI * 2) / t.length - Math.PI / 2 + rotation + (t.length === 6 ? Math.PI / 6 : 0),
      x = 37 * Math.cos(angle),
      y = 36 * Math.sin(angle),
      color = s === 'Fout' ? '#ff8b76' : colors[i],
      dx = (x * w) / 100,
      dy = (y * h) / 100;
    if (hud) {
      const n =
          (i + (Math.round((rotation * t.length) / (2 * Math.PI)) % t.length) + t.length) %
          t.length,
        side = n % 2,
        rows = Math.ceil((t.length - side) / 2);
      x = (side ? 1 : -1) * 36;
      y = rows === 1 ? 0 : (Math.floor(n / 2) / (rows - 1) - 0.5) * 62;
      color =
        s === 'Fout'
          ? '#ff785f'
          : [
              '#4dd7ff',
              '#f97293',
              '#ffcd74',
              '#998aff',
              '#3dffcc',
              '#52a4ff',
              '#fca7ff',
              '#79eba8',
              '#f89973',
              '#89a3ff',
            ][i];
    } else if (stationMode && t.length <= 6) {
      const step = (2 * Math.PI) / t.length,
        theta = Math.round(rotation / step) * step + i * step - Math.PI / 2;
      x = 38 * Math.cos(theta);
      y = 33 * Math.sin(theta);
      dx = (x * w) / 100;
      dy = (y * h) / 100;
    } else if (stationMode) {
      const spots = [
        [-34, -33],
        [0, -33],
        [34, -33],
        [36, -11],
        [36, 12],
        [34, 35],
        [0, 35],
        [-34, 35],
        [-36, 12],
        [-36, -11],
      ];
      const n =
        (i + (Math.round((rotation * t.length) / (2 * Math.PI)) % t.length) + t.length) % t.length;
      [x, y] = spots[Math.round((n * 10) / t.length) % 10];
      dx = (x * w) / 100;
      dy = (y * h) / 100;
    } else if (t.length > 7 && (w < 540 || h < 530)) {
      x = [-35, 0, 35, -35, 35, -35, 35, -35, 0, 35][i];
      y = [-35, -35, -35, -12, -12, 12, 12, 35, 35, 35][i];
      dx = (x * w) / 100;
      dy = (y * h) / 100;
    }
    b.className =
      'planet ' +
      ((idle ? idle.name === a.name : index === (a.slot ?? i)) ? 'selected ' : '') +
      ({ Bezig: 'working', Klaar: 'done', Fout: 'error' }[s] || '');
    b.style.left = 50 + x + '%';
    b.style.top = 48 + y + '%';
    b.style.setProperty('--c', color);
    b.querySelector('b').textContent =
      !j && automatic() && !demoStart
        ? ['Commander', 'Onderzoek', 'Bouw', 'Ontwerp', 'Test', 'Oplevering'][i] || a.name
        : a.name;
    let sub = b.querySelector('small');
    sub.className = s || '';
    sub.textContent = s
      ? (s === 'Klaar' ? '✓ ' : s === 'Bezig' ? '● ' : '') + s
      : a.model.replace('gpt-', '').replace('-', ' ');
    const phaseText = {
      Commander: 'Planning',
      Analist: 'Onderzoek',
      Developer: 'Ontwikkeling',
      Designer: 'Ontwerp',
      Tester: 'Controle',
      Manager: 'Oplevering',
    };
    b.dataset.activity =
      phaseText[a.name] ||
      ['Planning', 'Onderzoek', 'Uitvoering', 'Controle', 'Oplevering'][a.stage] ||
      'Aan het werk';
    b.title = a.name + ' · ' + a.model + ' · ' + a.role;
    b.onclick = () => {
      panel(true);
      tab = 'agent';
      idle = a.slot === -1 ? a : null;
      if (!idle) index = a.slot ?? i;
      render();
      if (innerWidth <= 900) $('aside').scrollIntoView({ behavior: 'smooth' });
    };
    let wire = wires[i],
      back = s === 'Klaar' && (demoStart || a.end > Date.now() - 3400);
    wire.className = 'wire' + (s === 'Bezig' ? ' path' : back ? ' path incoming' : '');
    wire.style.cssText =
      '--c:' +
      color +
      ';width:' +
      Math.hypot(dx, dy) +
      'px;transform:rotate(' +
      Math.atan2(dy, dx) +
      'rad)';
  });
  $('#cost').textContent = automatic()
    ? 'Eén bijdrage per geselecteerd model · één gezamenlijk eindantwoord'
    : t.length +
      ' modelaanroepen · ' +
      new Set(t.map((a) => a.model)).size +
      ' verschillende modellen';
}
onresize = () => {
  sky();
  if (team.length) draw();
};
function duration(ms) {
  let n = Math.max(0, Math.floor(ms / 1000)),
    z = (x) => String(x).padStart(2, '0');
  return (
    (n >= 3600 ? Math.floor(n / 3600) + ':' : '') + z(Math.floor(n / 60) % 60) + ':' + z(n % 60)
  );
}
function timing(j, now) {
  return UniverseETA.estimate(j, jobs, now);
}
function updateMeter(j) {
  if (!j?.updateProgress) return '';
  const { proven, total } = j.updateProgress;
  if (
    !Number.isInteger(total) ||
    total < 1 ||
    !Number.isInteger(proven) ||
    proven < 0 ||
    proven > total
  )
    return '';
  const percent = proven === total ? 100 : Math.min(99, Math.round((proven * 100) / total));
  const status = j.state === 'Fout' ? 'Gestopt bij fout' : j.state === 'Bezig' ? 'Bezig' : j.state;
  // Begin item progress
  const { checked, items, ready, gaps, chapter } = j.updateProgress;
  if (Number.isInteger(checked) && Number.isInteger(items) && items > 0 && checked >= 0 && checked <= items) {
    const itemPercent = Math.min(checked === items ? 100 : 99, Math.round(100 * checked / items));
    const label = (n, max, title, pct) =>
      '<div><strong>' + pct + '%</strong> ' + n + ' van ' + max + ' ' + title + '</div>' +
      '<progress aria-label="' + title + '" value="' + n + '" max="' + max + '"></progress>';
    const pending = [
      ready ? ready + ' wacht op eindcontrole' : '',
      gaps ? gaps + ' extra bewijs nodig' : ''
    ].filter(Boolean).join(' · ');
    return '<div class="updateMeter">' +
      label(checked, items, 'deelvereisten bewezen', itemPercent) +
      label(proven, total, 'testgroepen goedgekeurd', percent) +
      (chapter ? '<div>Hoofdstuk ' + chapter.number + ' · ' + chapter.checked + '/' + chapter.items + ' deelvereisten</div>' : '') +
      (pending ? '<div>' + pending + '</div>' : '') +
      '<div>' + esc(status) + ' · ' + j.council.steps.filter(s=>s.state==='Getest').length + '/' + j.council.steps.length + ' hoofdstukken getest</div></div>';
  }
  // End item progress
  return (
    '<div class="updateMeter"><div><strong>' +
    percent +
    '%</strong> ' +
    proven +
    ' van ' +
    total +
    ' testgroepen bewezen</div>' +
    '<progress aria-label="Bewezen testgroepen" value="' +
    proven +
    '" max="' +
    total +
    '"></progress>' +
    '<div>' +
    esc(status) +
    ' · ' +
    j.council.steps.filter((s) => s.state === 'Getest').length +
    ' van ' +
    j.council.steps.length +
    ' hoofdstukken getest</div></div>'
  );
}
function progressClock(j) {
  if (j.state === 'Klaar' && j.clock?.active)
    return '<small class="workedFor">Afgerond in ' + duration(j.clock.active) + '</small>';
  if (j.state !== 'Bezig') return '';
  const estimate = timing(j, Date.now());
  const fields = [
    ['elapsed', 'Verstreken', duration(estimate.elapsed)],
    ['rest', 'Nog ±', estimate.rest],
    ['total', 'Totaal ±', estimate.total],
  ];
  return (
    '<div class="workTime" data-eta-job="' +
    esc(j.id) +
    '">' +
    fields
      .map(
        ([id, label, time]) =>
          '<div><small>' + label + '</small><b data-time="' + id + '">' + esc(time) + '</b></div>',
      )
      .join('') +
    '<span data-time="note">' +
    esc(estimate.note) +
    '</span></div>'
  );
}
function updateTimes() {
  if (document.hidden) return;
  const now = Date.now(),
    cache = new Map();
  for (const box of document.querySelectorAll('[data-eta-job]')) {
    const id = box.dataset.etaJob,
      j = jobs.find((x) => x.id === id);
    if (j?.state !== 'Bezig') continue;
    if (!cache.has(id)) cache.set(id, timing(j, now));
    const t = cache.get(id);
    for (const field of box.querySelectorAll('[data-time]')) {
      const name = field.dataset.time,
        value = name === 'elapsed' ? duration(t.elapsed) : t[name];
      if (field.textContent !== value) field.textContent = value;
    }
  }
}
setInterval(updateTimes, 500);
function tickMission() {
  const j = job(),
    box = $('#missionTime');
  if (!j || !box) return;
  const now = Date.now(),
    m = timing(j, now);
  const title = {
    Commander: 'Taken verdelen',
    Analist: 'Bronnen en vereisten onderzoeken',
    Designer: 'Interface en gebruikservaring uitwerken',
    Developer: 'Code schrijven en testen',
    Tester: 'Werking controleren en fouten herstellen',
    Manager: 'Resultaten controleren en opleveren',
  };
  const put = (key, value) => {
    let e = box.querySelector(key);
    if (e && e.textContent !== value) e.textContent = value;
  };
  put('#elapsed', duration(m.elapsed));
  put('#remain', j.parallel && j.team.length === 1 ? 'Plan…' : m.rest);
  put('#overall', j.parallel && j.team.length === 1 ? 'Plan…' : m.total);
  j.team.forEach((a, i) => {
    let working = a.state === 'Bezig',
      spent = a.start ? duration((a.end || now) - a.start) : '';
    put('#status' + i, a.state + (spent ? ' · ' + spent : ''));
    put(
      '#doing' + i,
      working
        ? (j.parallel
            ? (a.message || a.role).slice(0, 130)
            : (j.project && title[a.name]) || a.role) +
            ' · nog ± ' +
            m.range(m.ranges[i])
        : '',
    );
  });
}
// Begin live agents
function liveAgents(j) {
  const specialists = Array.isArray(j.council?.workers);
  const rows = (specialists ? j.council.workers : j.team).map((a) => ({
    ...a,
    state: a.state === 'Bezig' && j.state !== 'Bezig'
      ? (j.state === 'Gepauzeerd' ? 'Gepauzeerd' : 'Onderbroken') : a.state,
  }));
  const count = (state) => rows.filter((a) => a.state === state).length;
  const busy = count('Bezig'), done = count('Klaar'), skipped = count('Overgeslagen');
  const label = [busy + ' bezig', done + ' klaar'];
  if (skipped) label.push(skipped + ' overgeslagen');
  if (count('Fout')) label.push(count('Fout') + ' fout');
  if (count('Wacht')) label.push(count('Wacht') + ' wachtend');
  const summary = '<small>' + esc(j.state) + (specialists ? ' · Huidige ronde' : ' · Team') +
    '</small><strong class="agentCounts" role="status">' + label.join(' · ') + '</strong>';
  if (!specialists) return summary;
  const list = rows.sort((a,b) => Number(b.state === 'Bezig') - Number(a.state === 'Bezig'))
    .map(a => '<li><b>' + esc(a.name) + '</b><span>' +
      esc(a.state === 'Bezig' && a.activity ? a.activity : a.state) +
      '</span><small>' + esc(a.model || 'Model nog onbekend') + '</small></li>').join('');
  return summary + (list ? '<ul class="agentRoster">' + list + '</ul>' : '') +
    (specialists && !busy && j.state === 'Bezig'
      ? '<small>Geen AI-aanroep actief · ' + esc(j.council.phase || 'Voorbereiden') + '</small>' : '');
}
function missionPanel(j) {
  const header = '<div class="clockbox" id="missionTime">' + liveAgents(j);
  if (Array.isArray(j.council?.workers))
    return header + '<small>Verstreken · <span id="elapsed"></span></small></div>';
  return (
    header + '<div class="track">' +
    // End live agents
    j.team.map((a) => '<i class="' + a.state + '"></i>').join('') +
    '</div><div class="times"><div><small>Verstreken</small><b id="elapsed"></b></div><div><small>Nog ±</small><b id="remain"></b></div><div><small>Totaal ±</small><b id="overall"></b></div></div><div class="timeline">' +
    j.team
      .map(
        (a, i) =>
          '<button data-idx="' +
          i +
          '" class="' +
          (index === i ? 'current' : '') +
          '"><b>' +
          esc(a.name) +
          '</b><span id="status' +
          i +
          '" class="' +
          a.state +
          '"></span>' +
          (a.model ? '<small>' + esc(a.model) + '</small>' : '') +
          (a.state === 'Bezig' ? '<small id="doing' + i + '"></small>' : '') +
          '</button>',
      )
      .join('') +
    '</div><details><summary>Hoe betrouwbaar is de schatting?</summary><p>Universe schat de tijd per model, taak, bijlage en beschikbare werkplek. Vanaf drie vergelijkbare metingen tellen echte looptijden mee. Parallel werk overlapt. Het samenvoegen, controleren en schrijven komt daarna. Pauzes en interviews tellen bij nieuwe opdrachten niet mee.</p></details></div>'
  );
}

function limits(n) {
  return [1, 2, 3, 4, 5]
    .map(
      (k) =>
        '<option ' + (k === n ? 'selected' : '') + ' value="' + k + '">' + k + ' tegelijk</option>',
    )
    .join('');
}
function automatic() {
  return ready && $('#mode').value === 'auto';
}
let metering = false,
  currentQuota = null;
function dayBreakdown(b) {
  const fmt = (n) => n.toLocaleString('nl-NL');
  return (
    fmt(b.spent ?? b.used) +
    ' vandaag' +
    (b.days
      ? ' · ' + fmt(b.opening) + '% bij dagstart ÷ ' + b.days + (b.days === 1 ? ' dag' : ' dagen')
      : '') +
    ' · ' +
    fmt(b.left ?? Math.max(0, b.limit - b.used)) +
    ' over'
  );
}
async function dailyChoice(root, { manual = false, force = false } = {}) {
  const pref = window.projectDesk?.pref?.(root) || {};
  const selected = pref.model || routeSettings.routes?.[root] || routeSettings.routing || 'Hybride';
  const codexOnly = pref.mode === 'one' && /^(gpt-|Codex$)/.test(selected);
  if (
    !force &&
    (pref.mode === 'offline' || (pref.mode === 'one' && selected !== 'Hybride' && !codexOnly))
  )
    return {};
  if (codexOnly) manual = true;
  const q = await inspectQuota('refreshUsage');
  if (!q?.dayOnly || !q.daily) return {};
  const d = $('#dayChoice'),
    b = q.daily;
  if (d.open) return null;
  $('#dayValue').textContent =
    b.used.toLocaleString('nl-NL') +
    ' / ' +
    b.limit.toLocaleString('nl-NL') +
    ' procentpunt · ' +
    dayBreakdown(b);
  $('#dayMeter').value = b.used;
  $('#dayInfo').textContent =
    (b.hard
      ? 'Je dagbudget is bereikt.'
      : 'Universe houdt het laatste procentpunt vrij omdat metingen kunnen achterlopen.') +
    ' ' +
    (manual ? 'Deze opdracht vereist Codex.' : 'De andere beschikbare AI’s kunnen doorgaan.') +
    ' Extra verbruik boven de grens gaat af van je volgende dagbudget.';
  d.querySelector('button[value=skip]').hidden = manual;
  d.querySelector('button[value=skip]').autofocus = !manual;
  d.returnValue = 'cancel';
  d.showModal();
  return new Promise((resolve) =>
    d.addEventListener(
      'close',
      () =>
        resolve(
          d.returnValue === 'once'
            ? { codexOnce: b.day }
            : d.returnValue === 'skip' && !manual
              ? {}
              : null,
        ),
      { once: true },
    ),
  );
}
function quotaUI() {
  if (!metering) return;
  const link = window.studioChat?.forRoot(focused);
  if (chatReady && job())
    $('#sendChat').disabled =
      (link && (!link.connected || link.busy)) ||
      busy.includes(id) || ['Bezig', 'Gepauzeerd', 'Wacht op jou'].includes(job().state) ||
      sendingRoots.has(focused);
  const q = currentQuota;
  const codex =
    automatic() || team.some((t) => models.filter((m) => m.startsWith('gpt-')).includes(t.model));
  $('#start').disabled =
    !automatic() &&
    codex &&
    (!q || (q.hold && !q.dayOnly)) &&
    !selfRequest($('#task').value.trim());
  if ($('#resume'))
    $('#resume').disabled =
      busy.includes(id) ||
      (!job()?.council &&
        (!q || (q.hold && !q.dayOnly)) &&
        job()?.team.some((t) => models.filter((m) => m.startsWith('gpt-')).includes(t.model)));
}
let quotaBoundary;
async function inspectQuota(op) {
  try {
    const r = await fetch(
      url + (op ? '/action' : '/usage'),
      op
        ? { method: 'POST', body: JSON.stringify({ op, limit: Number($('#reserve').value) }) }
        : {},
    );
    if (!r.ok) throw Error();
    const q = await r.json();
    if (currentQuota?.at > q.at) return currentQuota;
    currentQuota = q;
    clearTimeout(quotaBoundary);
    const boundary = Math.min(q.daily?.reset ?? Infinity, ...(q.windows || []).map((w) => w.reset));
    if (Number.isFinite(boundary) && boundary > Date.now())
      quotaBoundary = setTimeout(() => inspectQuota(), boundary - Date.now() + 120);
    fetch(url + '/totals')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.rows) return;
        $('#allUsage').hidden = false;
        $('#calls').textContent = d.total + ' aanroepen';
        $('#tokenCount').textContent =
          d.tokens.toLocaleString('nl-NL') +
          ' gemeten tokens · ' +
          d.measured +
          ' van ' +
          d.total +
          ' aanroepen gemeten';
        $('#since').textContent = 'sinds ' + new Date(d.start).toLocaleDateString('nl-NL');
        const colors = ['#73ead3', '#a693ff', '#70b8ff', '#ffc782', '#e993cb'];
        $('#mix').innerHTML = d.rows
          .map((row, i) =>
            row.tokens
              ? '<span title="' +
                esc(row.name) +
                ' · ' +
                row.tokens +
                ' tokens" style="flex:' +
                Number(row.tokens) +
                ';background:' +
                colors[i % colors.length] +
                '"></span>'
              : '',
          )
          .join('');
        $('#mix').hidden = !d.tokens;
        $('#byAI').innerHTML = d.rows
          .map(
            (row, i) =>
              '<div class="qrow"><div><span style="color:' +
              colors[i % colors.length] +
              '">●</span> ' +
              esc(row.name) +
              '<br><small>' +
              esc(row.status) +
              (row.tokens ? ' · ' + row.tokens.toLocaleString('nl-NL') + ' tokens' : '') +
              (row.errors ? ' · ' + row.errors + ' mislukt' : '') +
              '</small></div><b>' +
              row.calls +
              '</b></div>',
          )
          .join('');
      })
      .catch(() => {});
    $('#budget').hidden = false;
    $('#qbadge').hidden = false;
    $('#qbadge').textContent = q.daily
      ? 'Codex · ' +
        q.daily.used.toLocaleString('nl-NL') +
        '/' +
        q.daily.limit.toLocaleString('nl-NL') +
        '%'
      : q.windows.length
        ? 'Codex · ' + q.remaining + '% over'
        : 'Codex · onbekend';
    $('#qbadge').title = q.daily
      ? 'Dagbudget · ' + dayBreakdown(q.daily) + (q.reason ? ' · ' + q.reason : '')
      : q.reason || 'Krapste venster nog ' + q.remaining + '%.';
    $('#windows').innerHTML = q.windows
      .map(
        (w) =>
          '<div class="qrow"><div>' +
          (w.minutes === 300 ? '5 uur' : w.minutes === 10080 ? 'Week' : w.minutes + ' min') +
          ' <small> · reset ' +
          new Date(w.reset).toLocaleString('nl-NL', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          }) +
          '</small></div><strong>' +
          w.left +
          '%</strong></div><div class="qbar ' +
          (w.left <= q.reserve + 5 ? 'warn' : '') +
          '"><i style="width:' +
          w.left +
          '%"></i><em style="left:' +
          q.reserve +
          '%"></em></div>',
      )
      .join('');
    if (q.daily) {
      const b = q.daily;
      $('#windows').insertAdjacentHTML(
        'afterbegin',
        '<div class="qrow"><div>Dagbudget</div><strong>' +
          b.used.toLocaleString('nl-NL') +
          ' / ' +
          b.limit.toLocaleString('nl-NL') +
          '%</strong></div><div class="qbar ' +
          (b.hold ? 'warn' : '') +
          '"><i style="width:' +
          b.limit
          ? Math.min(100, (b.used * 100) / b.limit)
          : 100 + '%"></i></div><small>' + esc(dayBreakdown(b)) + '</small>',
      );
    }
    $('#qnotice').textContent =
      q.reason ||
      (q.daily ? 'Accountbreed · nieuwe verdeling om middernacht en bij de weekreset.' : '');
    $('#qsummary').textContent =
      'Reserve ' + q.reserve + '% · geen nieuwe stappen bij ' + (q.reserve + 5) + '%';
    $('#reading').textContent = 'Meting ' + new Date(q.at).toLocaleTimeString('nl-NL');
    $('#reserve').value = String(q.reserve);
  } catch {
    currentQuota = null;
    $('#qnotice').textContent = 'Geen verbinding met de verbruiksmeter.';
    $('#qbadge').textContent = 'Codex · offline';
    $('#windows').innerHTML = '';
  }
  quotaUI();
  return currentQuota;
}
$('#reserve').onchange = () => inspectQuota('reserve');
$('#refreshQuota').onclick = () => inspectQuota('refreshUsage');
$('#qbadge').onclick = () => {
  panel(true);
  $('aside').classList.add('showQuota');
  $('#budget').scrollIntoView({ behavior: 'smooth' });
  $('#budget details').open = true;
};
function enableMeter() {
  metering = true;
  inspectQuota();
  setInterval(() => inspectQuota(), 5000);
}

function settings() {
  $('#automatic').hidden = !ready;
  $('#pool').hidden = !automatic() || $('#access').value !== 'build';
  $('#permission').hidden = $('#access').value !== 'build';
  $('#manual').hidden = automatic();
  $('#model').parentElement.hidden = automatic();
  $('#agent').hidden = automatic();
  $('#smartNote').hidden = !automatic();
  const strategy = routeSettings.crew?.default?.mode || 'all';
  $('#smartNote b').textContent =
    'AI-netwerk · ' + { all: 'Iedereen', offline: 'Lokaal', auto: 'Slim', one: 'Eén AI' }[strategy];
  $('#smartNote p').textContent = {
    all: 'Alle beschikbare modellen leveren een bijdrage. Eén model verwerkt de resultaten.',
    offline: 'Alleen modellen op deze computer werken mee.',
    auto: 'De omvang van het team volgt uit de opdracht.',
    one: 'Eén model verzorgt het resultaat.',
  }[strategy];
  $('#tip').hidden = automatic();
  $('#teamHead').hidden = automatic();
  $('#tip').textContent = automatic()
    ? 'De Commander kiest 2–5 specialisten. Kies een agent om het model te bekijken.'
    : 'Kies een ruimteschip om zijn rol of model te wijzigen.';
  $('#cost').textContent = automatic()
    ? strategy === 'all'
      ? 'Iedereen gebruikt meer tijd en tegoed. Je kunt dit wijzigen in AI-netwerk.'
      : 'Kies je team in AI-netwerk.'
    : team.length + ' modelaanroepen per missie';
}
function flow(j) {
  if (j.legacy)
    return j.state === 'Bezig'
      ? '<p>Bedien de actieve missie vanuit het oorspronkelijke venster.</p>'
      : '';
  if (!j.parallel) return '';
  let steps = ['Plan', 'Bouw', 'Samen', 'Test', 'Oplevering'];
  let html =
    '<div class="chain">' +
    steps
      .map((s, i) => {
        let list = j.team.filter((a) => a.stage === i),
          state = list.some((a) => a.state === 'Fout')
            ? 'Fout'
            : list.some((a) => a.state === 'Bezig')
              ? 'Bezig'
              : list.length && list.every((a) => a.state === 'Klaar')
                ? 'Klaar'
                : 'Wacht';
        return (
          '<div class="' +
          state +
          '">' +
          s +
          '<br>' +
          list
            .map(
              (a) =>
                '<button title="' +
                esc(a.name).replaceAll('"', '&quot;') +
                '" data-idx="' +
                j.team.indexOf(a) +
                '" class="' +
                a.state +
                '">' +
                (a.state === 'Klaar'
                  ? '✓'
                  : a.state === 'Bezig'
                    ? '●'
                    : a.state === 'Fout'
                      ? '!'
                      : '○') +
                '</button>',
            )
            .join('') +
          '</div>'
        );
      })
      .join('') +
    '</div>';
  if (!['Gestopt', 'Klaar'].includes(j.state))
    html +=
      '<label>Maximum per missie<select id="changeLimit">' + limits(j.limit) + '</select></label>';
  let a = j.team[index],
    prior = j.team.filter((t) => t.stage === a.stage - 1);
  if (a.why) html += '<p class="policy"><b>' + esc(a.model) + '</b><br>' + esc(a.why) + '</p>';
  html += '<p><b>' + esc(a.name) + '</b> · ' + esc(a.role) + '</p>';
  if (prior.length)
    html +=
      '<p>Afhankelijk van ' +
      prior.map((t) => esc(t.name) + (t.state === 'Klaar' ? ' ✓' : '')).join(', ') +
      '</p>';
  if (j.conflicts?.length)
    html +=
      '<details><summary>' +
      j.conflicts.length +
      ' bestandsconflicten gemeld</summary><p>' +
      esc(j.conflicts.join('\n')) +
      '</p></details>';
  if (j.events?.length)
    html +=
      '<details class="feed" open><summary>Teamberichten · ' +
      j.events.length +
      '</summary>' +
      j.events
        .slice(0, 20)
        .map(
          (e) =>
            '<p><small>' +
            new Date(e.time).toLocaleTimeString('nl-NL') +
            '</small> ' +
            esc(e.text) +
            '</p>',
        )
        .join('') +
      '</details>';
  return (
    html +
    '<p>Obsidian · ' +
    (j.memory ? 'Gedeelde notities aan' : 'Alleen status en overdracht') +
    '</p>'
  );
}

const pendingMedia = new Map(),
  preparing = new Set();
function staged(r) {
  return pendingMedia.get(r) || [];
}
function mediaRow() {
  const div = $('#pendingFiles');
  div.replaceChildren();
  for (const [i, f] of staged(focused).entries()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = f.name + ' ×';
    b.disabled = preparing.has(focused);
    b.onclick = () => {
      staged(focused).splice(i, 1);
      mediaRow();
    };
    div.append(b);
  }
  $('#attach').disabled = preparing.has(focused);
  if (preparing.has(focused)) $('#chatNotice').textContent = 'Bestand verwerken · inhoud uitlezen…';
}
function selectMedia(files) {
  if (!focused || preparing.has(focused)) return;
  const all = [...staged(focused), ...Array.from(files)];
  const err =
    all.length > 4 ||
    (all.length > 1 &&
      all.some((f) => f.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(f.name)))
      ? 'Maximaal vier bestanden óf één video.'
      : all.some((f) => f.size > 100 * 1024 * 1024)
        ? 'Maximaal 100 MB per bestand.'
        : '';
  if (err) {
    seen.set(focused, err);
    $('#chatNotice').textContent = err;
    return;
  }
  seen.delete(focused);
  pendingMedia.set(focused, all);
  chatRender();
  $('#message').focus();
}
$('#attach').onclick = () => $('#mediaPick').click();
$('#mediaPick').onchange = (e) => {
  selectMedia(e.target.files);
  e.target.value = '';
};
$('#thread').addEventListener('paste', (e) => {
  if (e.clipboardData?.files?.length) {
    e.preventDefault();
    selectMedia(e.clipboardData.files);
  }
});
for (const type of ['dragover', 'drop'])
  $('#thread').addEventListener(type, (e) => {
    if (e.dataTransfer?.types.includes('Files')) {
      e.preventDefault();
      if (type === 'drop') selectMedia(e.dataTransfer.files);
    }
  });
async function uploadMedia(r) {
  const ids = [];
  for (const file of staged(r)) {
    if (!file.cacheId) {
      const res = await fetch(url + '/attachment', {
        method: 'POST',
        headers: { 'X-Project': r, 'X-Filename': encodeURIComponent(file.name) },
        body: file,
      });
      const data = await res.json();
      if (!res.ok) throw Error(data);
      file.cacheId = data.id;
    }
    ids.push(file.cacheId);
  }
  return ids;
}
function mediaSummary(t) {
  return (t.media || [])
    .map(
      (m) =>
        '<p class="mediaInfo">' +
        esc(m.name) +
        ' · ' +
        (m.document
          ? m.characters + ' tekens' + (m.truncated ? ' · ingekort' : '')
          : m.video
            ? m.count + ' beelden · ' + esc(m.audio)
            : 'Afbeelding') +
        '</p>' +
        (m.transcript
          ? '<details><summary>Spraak bekijken</summary><p>' + esc(m.transcript) + '</p></details>'
          : ''),
    )
    .join('');
}

let chatReady = false,
  tab = 'chat',
  focused = '',
  sendingRoots = new Set(),
  messagesKey = '',
  seen = new Map();
const rootOf = (j) => j?.rootId || j?.id || '';
const threadJobs = (r) => jobs.filter((j) => rootOf(j) === r);
const rootJob = (r) => jobs.find((j) => j.id === r);
const projectName = (r) =>
  r === '@knowledge'
    ? 'Gedeelde kennis'
    : rootJob(r)?.title || rootJob(r)?.task.slice(0, 45) || 'Project';
const draftKey = (r) => 'universe-draft-' + r;
function groups() {
  const groups = new Map();
  for (const j of jobs) if (!groups.has(rootOf(j))) groups.set(rootOf(j), j);
  return [...groups.values()];
}
function sidebar() {
  if (!chatReady) return;
  panelExtras();
  const q = $('#searchProjects').value.toLowerCase(),
    list = groups();
  $('#projectHeading').textContent = id ? projectName(rootOf(job())) : 'Nieuw project';
  $('#history').innerHTML =
    '<option value="">＋ Nieuw project</option>' +
    list
      .map(
        (j) =>
          '<option value="' +
          j.id +
          '">' +
          esc(projectName(rootOf(j))) +
          ' · ' +
          esc(j.state) +
          '</option>',
      )
      .join('');
  $('#history').value = id;
  const matches = list.filter((j) => projectName(rootOf(j)).toLowerCase().includes(q));
  const category = (label, standalone) => {
    const items = matches.filter((j) => !!rootJob(rootOf(j))?.standalone === standalone);
    if (!items.length) return '';
    return (
      '<h4>' +
      label +
      '</h4>' +
      items
        .map((j) => {
          const r = rootOf(j),
            active = r === rootOf(job()),
            total = threadJobs(r).filter((x) => !x.empty).length;
          const qty = standalone
            ? total === 1
              ? 'bericht'
              : 'berichten'
            : total === 1
              ? 'opdracht'
              : 'opdrachten';
          return (
            '<button class="' +
            (active ? 'chosen' : '') +
            '" data-project="' +
            j.id +
            '"' +
            (active ? ' aria-current="true"' : '') +
            '><b>' +
            esc(projectName(r)) +
            '</b><small class="' +
            j.state +
            '">' +
            (j.state === 'Bezig' ? '● ' : '') +
            esc(j.empty ? 'Nieuw' : j.state) +
            ' · ' +
            total +
            ' ' +
            qty +
            '</small></button>'
          );
        })
        .join('')
    );
  };
  $('#projectList').innerHTML =
    category('Losse chats', true) + category('Projecten', false) ||
    '<small>Geen chats of projecten gevonden</small>';
  document
    .querySelectorAll('[data-project]')
    .forEach((b) => (b.onclick = () => choose(b.dataset.project)));
}
function viewTab() {
  const active = !!job() && chatReady,
    show = active && tab === 'chat';
  $('#thread').hidden = !active;
  $('aside').classList.toggle('threadMode', show);
  $('#toAgent').classList.toggle('on', !show);
  $('#toChat').classList.toggle('on', show);
  $('#dialog').hidden = !show;
  $('#composer').hidden = !show || job()?.state === 'Wacht op jou';
  $('#idleInfo').hidden = show;
  if (show && messagesKey === '') $('#dialog').scrollTop = $('#dialog').scrollHeight;
}

function selfRequest(text) {
  if (job()?.standalone) return false;
  if (/^\/universe(?:\s|$)/i.test(text.trim())) return true;
  const mode = $('#chatIntent').value;
  return (
    mode === 'self' ||
    (mode !== 'ask' &&
      (!!window.projectEdit.self(text, []) &&
        (/\b(jezelf|universe zelf|agent universe|de universe|universe)\b/i.test(text) &&
          (wantsChanges(text) ||
            (/^(maak|verbeter|pas|fix|verander|update|optimaliseer)\b/i.test(text) &&
              !/\b(niet|geen|nooit)\b/i.test(text))) &&
          !/(clipverse|via universe|aan universe)/i.test(text))))
  );
}
function wantsChanges(text) {
  const mode = $('#chatIntent').value;
  if (mode === 'ask') return false;
  if (job()?.project && window.projectEdit.folderConfirmation(text))
    return !!window.projectEdit.retry(text, job(), projectDesk.selected(rootOf(job())).scope);
  if (job()?.standalone && !job().project)
    return mode === 'edit' || (window.projectEdit(text) && /(?:\.[a-z0-9]{1,6}|\b(?:website|webapp|app|script|programma|webpagina|game|bestand))\b/i.test(text));
  if (!job()?.project) return false;
  return mode === 'edit' || window.projectEdit(text);
}
$('#chatIntent').onchange = () => {
  hint();
  quotaUI();
};
$('#task').addEventListener('input', quotaUI);
function hint() {
  if (window.studioChat?.forRoot(focused)) {
    $('#message').placeholder = 'Wat wil je in Roblox Studio doen?';
    $('#help').textContent = 'Studio · stel een vraag of geef een bouwopdracht';
    return;
  }
  $('#message').placeholder = 'Stuur een bericht aan Universe…';
  $('#help').textContent = selfRequest($('#message').value)
    ? 'Universe zelf · via je AI-team'
    : wantsChanges($('#message').value)
      ? (job()?.standalone ? 'Universe werkt in de eigen map van deze chat.' : 'Universe kan bestanden in dit project wijzigen.')
      : job()?.standalone
        ? 'Bewerken gebruikt een eigen chatmap. Met /universe pas je Universe aan.'
        : 'Enter verstuurt · Shift + Enter voor nieuwe regel';
}
let voice = null;
let talkRec,
  talkRequest,
  spoken = false;
let ringtone;
const ring = $('#ring'),
  watchStates = new Map();
ring.onchange = async () => {
  if (!ring.checked) return;
  try {
    ringtone ??= new AudioContext();
    await ringtone.resume();
    chime();
  } catch {
    ring.checked = false;
    sayStatus('Geluid niet beschikbaar in deze browser.');
  }
};
function chime() {
  if (!ring.checked || !ringtone) return;
  for (const [i, hz] of [587, 880, 740].entries()) {
    const osc = ringtone.createOscillator(),
      gain = ringtone.createGain(),
      at = ringtone.currentTime + i * 0.14;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.06, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.38);
    osc.connect(gain);
    gain.connect(ringtone.destination);
    osc.start(at);
    osc.stop(at + 0.4);
  }
}
function checkAlerts(list) {
  for (const j of list) {
    if (
      watchStates.get(j.id) === 'Bezig' &&
      ['Fout', 'Gepauzeerd'].includes(j.state) &&
      ring.checked
    ) {
      chime();
      $('#openTalk').textContent = '☏ ' + j.state;
      $('#openTalk').title = 'Aandacht nodig · ' + j.task.slice(0, 55);
    }
    watchStates.set(j.id, j.state);
  }
}
const talk = $('#talk'),
  sayStatus = (s) => ($('#talkStatus').textContent = s);
function hangup() {
  const r = talkRec;
  talkRec = null;
  r?.abort();
  talkRequest?.abort();
  talkRequest = null;
  if (spoken) window.speechSynthesis?.cancel();
  spoken = false;
  $('#talkGo').disabled = false;
}
talk.onclose = () => {
  hangup();
  $('#talkLines').replaceChildren();
  $('#utterance').value = '';
};
$('#openTalk').onclick = () => {
  $('#openTalk').textContent = '☏ Gesprek';
  cancelVoice();
  talk.showModal();
  sayStatus('Lokale AI · alleen advies · geen projectwijzigingen');
};
$('#hangup').onclick = () => talk.close();
$('#listen').onclick = async () => {
  if (talkRec) {
    talkRec.stop();
    return;
  }
  if (talkRequest) return;
  const API = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!API) {
    sayStatus('Gebruik Win + H in het tekstvak en druk op Enter.');
    $('#utterance').focus();
    return;
  }
  if (!sessionStorage.talkOk) {
    if (
      !(await decision(
        'speak',
        'Start een spraakgesprek',
        'Je browser kan audio naar zijn spraakdienst sturen. Je vraag wordt automatisch naar het lokale model gestuurd en het antwoord wordt voorgelezen.',
        'Starten',
      ))
    )
      return;
    sessionStorage.talkOk = '1';
  }
  if (!talk.open) return;
  if (spoken) window.speechSynthesis.cancel();
  const rec = (talkRec = new API());
  rec.lang = 'nl-NL';
  rec.continuous = false;
  rec.onresult = (e) => {
    if (rec !== talkRec) return;
    $('#utterance').value = e.results[0][0].transcript;
    talkRec = null;
    rec.stop();
    $('#talkForm').requestSubmit();
  };
  rec.onerror = () => {
    if (rec === talkRec) {
      talkRec = null;
      sayStatus('Geen spraak ontvangen. Controleer je microfoon of typ je vraag.');
    }
  };
  rec.onend = () => {
    if (rec === talkRec) {
      talkRec = null;
      sayStatus('Klaar om te luisteren');
    }
  };
  try {
    rec.start();
    sayStatus('Luistert… Spreek je vraag in.');
  } catch {
    rec.onerror();
  }
};
$('#talkForm').onsubmit = async (e) => {
  e.preventDefault();
  const task = $('#utterance').value.trim(),
    lines = $('#talkLines');
  if (!task || talkRequest) return;
  if (talkRec) {
    const r = talkRec;
    talkRec = null;
    r.abort();
  }
  const ctrl = (talkRequest = new AbortController());
  $('#talkGo').disabled = true;
  sayStatus('Lokaal antwoord voorbereiden…');
  try {
    const res = await fetch(url + '/action', {
      method: 'POST',
      signal: ctrl.signal,
      body: JSON.stringify({ op: 'localTalk', task, items: lines.innerText.slice(-1350) }),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data);
    if (ctrl.signal.aborted) return;
    for (const value of ['Jij · ' + task, data.model + ' · ' + data.answer]) {
      let p = document.createElement('p');
      p.textContent = value;
      lines.append(p);
    }
    lines.scrollTop = lines.scrollHeight;
    $('#utterance').value = '';
    sayStatus(data.model + ' · lokaal · geen Codex-verbruik');
    if ($('#readOut').checked && window.speechSynthesis) {
      const u = new SpeechSynthesisUtterance(data.answer);
      u.lang = 'nl-NL';
      spoken = true;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    }
  } catch (err) {
    if (!ctrl.signal.aborted) sayStatus(err.message);
  } finally {
    if (talkRequest === ctrl) {
      talkRequest = null;
      $('#talkGo').disabled = false;
    }
  }
};
function cancelVoice() {
  const old = voice;
  voice = null;
  old?.abort();
  $('#speak').setAttribute('aria-pressed', 'false');
  $('#speak').innerHTML = glyph('speak') + 'Dicteren';
  $('#voiceInfo').textContent = '';
}
$('#speak').onclick = async () => {
  if (voice) {
    voice.stop();
    return;
  }
  const input = $('#message'),
    Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  input.focus();
  if (!Speech) {
    $('#voiceInfo').textContent = 'Gebruik Win + H om te dicteren.';
    return;
  }
  if (!sessionStorage.voiceOk) {
    if (
      !(await decision(
        'speak',
        'Dicteren starten?',
        'Je browser kan audio naar zijn spraakdienst sturen. Controleer je tekst voor je die verstuurt.',
        'Dicteren',
      ))
    )
      return;
    input.focus();
    sessionStorage.voiceOk = '1';
  }
  const rec = (voice = new Speech()),
    target = focused;
  rec.lang = 'nl-NL';
  rec.continuous = true;
  rec.onresult = (e) => {
    if (voice !== rec || target !== focused) return;
    for (let i = e.resultIndex; i < e.results.length; i++)
      if (e.results[i].isFinal) {
        const value = e.results[i][0].transcript.trim();
        if (value && input.value.length + value.length + 1 <= input.maxLength) {
          input.value += (input.value ? ' ' : '') + value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
  };
  rec.onend = () => {
    if (rec === voice) cancelVoice();
  };
  rec.onerror = () => {
    if (rec === voice) {
      cancelVoice();
      $('#voiceInfo').textContent = 'Dicteren mislukt. Probeer Win + H.';
    }
  };
  $('#speak').textContent = 'Stop opname';
  $('#speak').setAttribute('aria-pressed', 'true');
  try {
    rec.start();
  } catch {
    rec.onerror();
  }
};
$('#message').addEventListener('input', () => {
  hint();
  quotaUI();
});

function chatRender() {
  if (!chatReady) return;
  sidebar();
  viewTab();
  const j = job(),
    r = rootOf(j),
    switched = focused !== r;
  if (switched) {
    $('#chatIntent').value = 'auto';
    focused = r;
    $('#renameBox').hidden = true;
    $('aside').classList.remove('showQuota');
    messagesKey = '';
  }
  if (!j) return;
  if (switched) {
    $('#message').value = sessionStorage.getItem(draftKey(r)) || '';
    cancelVoice();
    hint();
  }

  window.projectDesk?.controls(r);
  const standalone = !!rootJob(r)?.standalone;
  $('#chatIntent').hidden = false;
  $('#chatIntent option[value="self"]').hidden = standalone;
  if (standalone && $('#chatIntent').value === 'self') $('#chatIntent').value = 'auto';
  $('#dialog').setAttribute('aria-label', standalone ? 'Losse chat' : 'Projectgesprek');
  $('#threadName').textContent = projectName(r);
  $('#threadState').textContent = j.empty ? 'Nieuw' : j.state;
  $('#queueMsg').hidden =
    !j.project || (!busy.includes(j.id) && !waiting.some((x) => x.root === r));
  $('#chatStop').hidden = j.legacy || j.state !== 'Bezig';
  const list = threadJobs(r)
      .filter((x) => !x.empty)
      .reverse(),
    key =
      r +
      list
        .map(
          (t) =>
            t.id +
            t.state +
            (t.council?.phase || '') +
            (t.updateProgress
              ? JSON.stringify([t.updateProgress, t.council.steps.map((s) => s.state)])
              : '') +
            (t.studio?.tests?.length || 0) +
            ':' +
            (t.studio?.steps?.map((step) => (step.checked ? 'c' : 'p')).join('') || '') +
            t.team.map((a) => a.state + a.model).join(),
        )
        .join();
  if (key !== messagesKey) {
    const d = $('#dialog'),
      atEnd = d.scrollHeight - d.scrollTop - d.clientHeight < 60;
    d.innerHTML = list
      .map((t) => {
        let time = new Date(t.created).toLocaleString('nl-NL', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        });
        let answer =
          t.team.at(-1)?.error ||
          t.team.at(-1)?.result ||
          t.team.find((a) => a.error)?.error ||
          t.pauseReason ||
          (t.state === 'Bezig'
            ? (t.team
                .filter((x) => x.state === 'Bezig')
                .map((x) => x.name)
                .join(' + ') || 'Agent') +
              ' · bezig…' +
              (t.team.some((a) => a.state === 'Klaar')
                ? '\nAfgerond · ' +
                  t.team
                    .filter((a) => a.state === 'Klaar')
                    .map((a) => a.name)
                    .join(', ')
                : '')
            : t.state);
        let q =
          t.task.length > 440
            ? '<details><summary>Bekijk de opdracht</summary><p>' + esc(t.task) + '</p></details>'
            : '<p>' + esc(t.task) + '</p>';
        const mine =
          '<div class="turn mine" data-turn="' +
          t.id +
          '"><small>Jij · ' +
          time +
          '</small>' +
          mediaSummary(t) +
          q +
          '</div>';
        if (t.state === 'Wacht op jou') return mine + (window.projectDesk?.intake(t) || '');
        if (t.council && t.state === 'Bezig') answer = t.council.phase + '…';
        if (t.council?.steps?.length)
          answer =
            (answer || '') +
            '\n\n' +
            t.council.steps
              .map(
                (s, i) =>
                  i +
                  1 +
                  '. ' +
                  s.title +
                  ' · ' +
                  s.state +
                  (s.tests ? ' · ' + s.tests + ' tests' : ''),
              )
              .join('\n');
        return (
          mine +
          '<div class="turn" data-turn="' +
          t.id +
          '"><small>' +
          esc(
            t.team.length > 1
              ? standalone
                ? 'AI-team'
                : 'Projectteam'
              : (t.localReason ? t.localReason + ' · ' : '') + (t.team[0]?.model || 'Universe'),
          ) +
          '</small>' +
          (t.council?.eco ? '<small class="ecoSummary">' + esc('Eco · '+t.council.eco.reason+' · '+t.council.eco.calls+' AI-aanroepen · '+t.council.eco.characters.toLocaleString('nl-NL')+' invoertekens · '+(t.council.eco.omitted||0)+' adviezen overgeslagen')+'</small>' : '') +
          (window.projectDesk?.trace(t) || '') +
          updateMeter(t) +
          progressClock(t) +
          (t.studio?.steps?.length
            ? '<details class="rbSteps"' +
              (t.state === 'Bezig' ? ' open' : '') +
              '><summary>Studio · ' +
              t.studio.steps.length +
              (t.studio.steps.length === 1 ? ' stap' : ' stappen') +
              '</summary><ol>' +
              t.studio.steps
                .map(
                  (step) =>
                    '<li>' +
                    esc(step.label) +
                    '<small>' +
                    esc(
                      step.check ||
                        (t.state === 'Bezig' ? 'Controleren…' : 'Controle niet afgerond'),
                    ) +
                    '</small></li>',
                )
                .join('') +
              '</ol></details>'
            : '') +
          studioReports(t) +
          '<p>' +
          formatAnswer(answer) +
          '</p><button class="copyTurn" data-copy="' +
          t.id +
          '">Kopieer</button></div>'
        );
      })
      .join('');
    window.projectDesk?.attach(j);
    if (!list.length)
      d.innerHTML = standalone
        ? '<h2>Waar wil je het over hebben?</h2><p>Stel een vraag of voeg een bestand toe. Dit gesprek heeft geen projectmap.</p>'
        : '<h2>Waar wil je aan werken?</h2><p>Stel een vraag of beschrijf wat je wilt laten bouwen.</p>';
    d.querySelectorAll('[data-copy]').forEach(
      (b) =>
        (b.onclick = async () => {
          await navigator.clipboard.writeText(b.previousElementSibling.innerText);
          b.textContent = 'Gekopieerd ✓';
        }),
    );
    messagesKey = key;
    if (switched || atEnd || list.length === 1) {
      d.scrollTop = d.scrollHeight;
      $('#intakeStep')?.scrollIntoView({ block: 'start' });
    }
  }
  if (j.state === 'Wacht op jou') $('#composer').hidden = true;
  const blocked = busy.includes(j.id) || ['Bezig', 'Gepauzeerd', 'Wacht op jou'].includes(j.state);
  $('#chatNotice').textContent = blocked
    ? j.state === 'Gepauzeerd'
      ? 'Hervat of stop de stap via Agents.'
      : 'Je kunt alvast je volgende bericht typen.'
    : seen.get(r) ||
      (metering && !currentQuota
        ? 'Verbruik controleren…'
        : currentQuota?.dayOnly
          ? 'Codex-dagbudget beschermd. Kies bij je volgende bericht of Codex meedoet.'
          : currentQuota?.hold
            ? 'Codex gepauzeerd · de andere beschikbare modellen kunnen verder.'
            : currentQuota?.reason || '');
  mediaRow();
  $('#sendChat').disabled = blocked || sendingRoots.has(r);
  window.studioChat?.paint(r);
}
$('#searchProjects').oninput = sidebar;
function panel(open) {
  document.body.classList.toggle('panelOpen', open);
  $('#panelSwitch').setAttribute('aria-expanded', open);
  $('#panelSwitch').lastChild.textContent = open ? ' Inklappen' : ' Chat';
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  if (open) drawer(false);
}
function drawer(open) {
  document.body.classList.toggle('drawer', open);
  $('#drawer').setAttribute('aria-expanded', open);
  if (open && innerWidth <= 900) panel(false);
}
$('#panelSwitch').insertAdjacentHTML('afterbegin', glyph('toChat'));
$('#panelSwitch').onclick = () => {
  const open = !document.body.classList.contains('panelOpen');
  panel(open);
  localStorage.setItem('universe.chatDock', open ? 'open' : 'closed');
};
panel(localStorage.getItem('universe.chatDock') !== 'closed');
$('#agentsSwitch').onclick = (e) =>
  e.currentTarget.setAttribute('aria-pressed', document.body.classList.toggle('agentsOn'));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
    drawer(false);
    if (innerWidth <= 900) panel(false);
  }
});
async function newStandalone() {
  if (!routeSettings.standaloneReady) {
    const msg = 'Herstart Universe volledig om losse chats te gebruiken.';
    $('#msg').textContent = msg;
    await decision('toChat', 'Nieuwe chat', msg, 'Sluiten');
    return;
  }
  const available = groups().find(
    (j) =>
      j.standalone &&
      j.empty &&
      !window.studioChat?.forRoot(j.id) &&
      j.title === 'Nieuwe chat' &&
      !sessionStorage.getItem(draftKey(j.id)) &&
      !staged(j.id).length &&
      !sendingRoots.has(j.id),
  );
  if (available) choose(available.id);
  else await action({ op: 'newChat' });
  if (job()?.standalone) $('#message').focus();
}
$('#freshChat').onclick = newStandalone;
$('#drawer').onclick = () => drawer(!document.body.classList.contains('drawer'));
$('#fresh').onclick = () => choose('');
$('#toChat').onclick = () => {
  idle = null;
  $('#idleInfo').textContent = '';
  tab = 'chat';
  $('aside').classList.remove('showQuota');
  viewTab();
  $('#dialog').scrollTop = $('#dialog').scrollHeight;
  $('#message').focus();
};
$('#toAgent').onclick = () => {
  tab = 'agent';
  viewTab();
};
$('#rename').onclick = () => {
  $('#renameBox').hidden = false;
  $('#projectName').value = projectName(focused);
  $('#projectName').select();
};
$('#cancelName').onclick = () => ($('#renameBox').hidden = true);
$('#renameBox').onsubmit = async (e) => {
  e.preventDefault();
  await action({ op: 'rename', id: focused, task: $('#projectName').value });
  $('#renameBox').hidden = true;
};

$('#message').oninput = () => {
  sessionStorage.setItem(draftKey(focused), $('#message').value);
  hint();
  quotaUI();
};
$('#message').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    if (!$('#sendChat').disabled) $('#composer').requestSubmit();
    else if (!$('#queueMsg').hidden) $('#queueMsg').click();
  }
};
$('#composer').onsubmit = async (e) => {
  e.preventDefault();
  const r = focused,
    old = id,
    studio = window.studioChat?.forRoot(r),
    task =
      $('#message').value.trim() ||
      (staged(focused).length
        ? 'Analyseer de bijlage en vat de belangrijkste informatie samen.'
        : ''),
    editingUniverse = !!(
      !studio && (job()?.standalone ? window.projectEdit.self(task, threadJobs(r)) : selfRequest(task))
    ),
    build = !studio && !editingUniverse && wantsChanges(task);
  if (!task || !r || sendingRoots.has(r) || $('#sendChat').disabled) return;
  if (editingUniverse && (staged(r).length || /^\/universe$/i.test(task))) {
    $('#chatNotice').textContent = staged(r).length
      ? 'Stuur een Universe-wijziging zonder bijlagen.'
      : 'Zet je wijziging achter /universe.';
    return;
  }
  if (
    (!studio && !(await projectDesk.permission(r, build || editingUniverse, editingUniverse))) ||
    focused !== r ||
    sendingRoots.has(r)
  )
    return;
  cancelVoice();
  sendingRoots.add(r);
  seen.delete(r);
  if (staged(r).length) preparing.add(r);
  chatRender();
  try {
    const exception = await dailyChoice(r, {
      manual: /^\/canva(?:\s|$)/i.test(task),
      force: /^\/canva(?:\s|$)/i.test(task),
    });
    if (!exception || focused !== r || id !== old) return;
    const attachments = await uploadMedia(r);
    if (focused !== r || id !== old) return;
    window.dispatchEvent(
      new CustomEvent('universe:chat-send', { detail: { root: r, pending: true } }),
    );
    const res = await fetch(url + '/action', {
        method: 'POST',
        body: JSON.stringify({
          op: 'chat',
          id: old,
          task: editingUniverse && !job()?.standalone && !/^\/universe\s/i.test(task) ? '/universe ' + task : task,
          build,
          attachments,
          approved: build || editingUniverse,
          ...exception,
          ...(studio
            ? {
                items: { studio: studio.lease },
                interview: projectDesk.selected(r).interview,
                intent: 'ask',
              }
            : editingUniverse
              ? { interview: projectDesk.selected(r).interview, intent: 'auto' }
              : projectDesk.selected(r)),
        }),
      }),
      next = await res.json();
    if (!res.ok) throw Error(next);
    if (!studio) projectDesk.reset(r);
    if (focused === r) $('#chatIntent').value = 'auto';
    pendingMedia.delete(r);
    if (sessionStorage.getItem(draftKey(r))?.trim() === task)
      sessionStorage.removeItem(draftKey(r));
    if (focused === r) {
      if ($('#message').value.trim() === task) $('#message').value = '';
      $('#message').style.height = 'auto';
      hint();
    }
    await load();
    if (focused === r && jobs.some((t) => t.id === next)) {
      id = next;
      index = 0;
      tab = 'chat';
      render();
      $('#dialog').scrollTop = $('#dialog').scrollHeight;
      $('#intakeStep')?.scrollIntoView({ block: 'start' });
    }
  } catch (err) {
    seen.set(r, err.message);
  } finally {
    preparing.delete(r);
    sendingRoots.delete(r);
    window.dispatchEvent(
      new CustomEvent('universe:chat-send', { detail: { root: r, pending: false } }),
    );
    chatRender();
  }
};

function render() {
  chatRender();
  queueMicrotask(quotaUI);
  draw();
  let j = job(),
    a = agents()[index];
  $('#idleInfo').textContent = idle ? idle.name + ' · Stand-by. ' + idle.role : '';
  $('#edit').hidden = !!j;
  $('#monitor').hidden = !j;
  if (!j) {
    settings();
    $('#agent').textContent = automatic()
      ? 'MODEL ' + (index + 1) + ' / ' + team.length
      : a.name +
        '   /   ' +
        ['COMMANDO', 'SPECIALIST', 'CONTROLE', 'EINDREDACTIE'][
          index === 0 ? 0 : index === team.length - 1 ? 3 : a.name === 'Tester' ? 2 : 1
        ];
    $('#name').value = a.name;
    $('#name').disabled =
      a.name === 'Developer' || index === 0 || index === team.length - 1 || a.name === 'Tester';
    $('#role').value = a.role;
    $('#model').innerHTML = options();
    $('#model').value = models.indexOf(a.model);
    $('#remove').disabled =
      a.name === 'Developer' || index === 0 || index === team.length - 1 || team.length <= 3;
    $('#add').disabled = team.length >= 10;
    return;
  }
  let active = !j.legacy && j.state === 'Bezig',
    retry = !j.legacy && ['Gepauzeerd', 'Fout'].includes(j.state);
  $('#monitor').innerHTML =
    (j.pauseReason && j.state === 'Gepauzeerd'
      ? '<div class="hold">' +
        esc(j.pauseReason) +
        ' Opgeslagen. Universe hervat automatisch zodra de meting genoeg ruimte aangeeft.</div>'
      : '') +
    missionPanel(j) +
    flow(j) +
    (j.project
      ? '<button id="openFolder">Open projectmap ↗</button> <button id="copyPath">Kopieer pad</button><p><a style="color:#83f5d6" href="obsidian://open?vault=2d1af52bedc99c63&amp;file=Agent%20Universe%2FMissies%2F' +
        encodeURIComponent(j.rootId || j.id) +
        '">Open in Obsidian ↗</a></p><details><summary>Projectpad</summary><p id="projectPath">' +
        esc(j.project) +
        '</p></details>'
      : '') +
    '<details id="brief"><summary>Volledige opdracht</summary><p>' +
    esc(j.task) +
    '</p></details>' +
    (active ? '<button id="pause">Pauze na deze stap</button> ' : '') +
    (retry
      ? (j.state === 'Fout'
          ? '<label>Opnieuw proberen met<select id="retry"><option value="">Zelfde model</option>' +
            options() +
            '</select></label>'
          : '') +
        '<button id="resume" ' +
        (busy.includes(id) ? 'disabled' : '') +
        '>Hervatten</button> '
      : '') +
    (active || retry ? '<button id="stop">Stop</button>' : '') +
    (Array.isArray(j.council?.workers) ? '<h3>Hoofdtaak ' : '<h3>AGENT ') +
    (index + 1) +
    ' / ' +
    j.team.length +
    '</h3><h2>' +
    esc(a.name) +
    '</h2><b class="' +
    a.state +
    '">' +
    a.state +
    '</b> · ' +
    esc(a.model) +
    (a.end && a.start ? ' · ' + Math.round((a.end - a.start) / 1000) + ' s' : '') +
    '<p>' +
    esc(a.role) +
    '</p><h3>' +
    (index === j.team.length - 1 ? 'EINDRESULTAAT' : 'BIJDRAGE') +
    '</h3><div id="answer">' +
    esc(
      a.result ||
        a.error ||
        (a.state === 'Bezig'
          ? 'Werkt aan de opdracht sinds ' + new Date(a.start).toLocaleTimeString('nl-NL')
          : a.state === 'Gestopt'
            ? 'Gestopt'
            : 'Wacht op de vorige stap.'),
    ) +
    '</div>' +
    (a.result ? '<button class="primary" id="download">Bewaar bijdrage ↓</button>' : '');
  if ($('#changeLimit'))
    $('#changeLimit').onchange = (e) => action({ op: 'limit', id, limit: Number(e.target.value) });
  tickMission();
  document.querySelectorAll('[data-idx]').forEach(
    (btn) =>
      (btn.onclick = () => {
        idle = null;
        index = Number(btn.dataset.idx);
        render();
      }),
  );
  if (j.project) {
    $('#openFolder').onclick = async () => {
      try {
        let r = await fetch(url + '/action', {
          method: 'POST',
          body: JSON.stringify({ op: 'open', id }),
        });
        if (!r.ok) throw Error(await r.json());
        $('#msg').textContent =
          'Verkenner aangevraagd. Geen venster? Kopieer het pad naar de adresbalk van Verkenner.';
      } catch (e) {
        $('#msg').textContent = e.message;
      }
    };
    $('#copyPath').onclick = async () => {
      try {
        await navigator.clipboard.writeText(j.project);
        $('#copyPath').textContent = 'Gekopieerd ✓';
      } catch {
        $('#projectPath').parentElement.open = true;
        window.getSelection().selectAllChildren($('#projectPath'));
      }
    };
  }
  for (let op of ['pause', 'resume', 'stop'])
    if ($('#' + op))
      $('#' + op).onclick = () =>
        action({ op, id, model: $('#retry')?.value ? models[$('#retry').value] : undefined });
  if (a.result)
    $('#download').onclick = () => {
      let link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([a.result], { type: 'text/plain' }));
      link.download = 'Universe-' + (index + 1) + '.md';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 3000);
    };
}
function choose(v) {
  panel(true);
  document.body.classList.remove('drawer');
  idle = null;
  document.body.classList.remove('wide');
  tab = 'chat';
  messagesKey = '';
  demoStart = 0;
  $('#demo').textContent = '▷ Voorbeeld';
  id = v;
  index = 0;
  $('#history').value = v;
  $('#msg').textContent = '';
  render();
  $('aside').scrollTop = 0;
  window.dispatchEvent(new Event('universe:project'));
}
let stateTag = '',
  latestLoad = 0;
async function load() {
  const seq = ++latestLoad;
  const response = await fetch(
    url + '/state',
    stateTag ? { headers: { 'If-None-Match': stateTag } } : {},
  );
  const s = response.status === 304 ? previous : await response.text();
  if (seq !== latestLoad) return;
  if (!response.ok && response.status !== 304) throw Error('Projectgegevens ophalen mislukt.');
  if ($('#live').textContent !== '● Verbonden') $('#live').textContent = '● Verbonden';
  if (previous === s) {
    if (response.status !== 304) stateTag = response.headers.get('etag') || '';
    if (id) {
      if (!document.body.classList.contains('atlasMode')) draw();
      if (job()?.state === 'Bezig') tickMission();
    }
    return;
  }
  let d = JSON.parse(s),
    before = job()?.state;
  checkAlerts(d.jobs || []);
  $('#providers').hidden = !d.routing;
  routeSettings = d;
  showRouting();
  chatReady = !!d.chatReady;
  $('#attach').hidden = !d.mediaReady;
  $('#mediaHelp').hidden = !d.mediaReady;
  document.body.classList.toggle('projects', chatReady);
  $('#projects').hidden = !chatReady;
  bin = d.trash || [];
  waiting = d.waiting || [];
  pausedQueues = d.queuePaused || [];
  if (d.meterReady && !metering) enableMeter();
  if (!d.meterReady) {
    $('#start').disabled = true;
    $('#msg').textContent =
      'Oud venster zonder verbruiksbeveiliging. Open Start Universe.cmd voor een nieuwe missie.';
  }
  ready = !!d.parallelReady;
  jobs = d.jobs;
  busy = d.busy;
  models = d.models;
  roles = d.roles;
  if (id && !job()) {
    id = jobs[0]?.id || '';
    index = 0;
    idle = null;
    tab = 'chat';
    document.body.classList.remove('wide');
  }
  if (!team.length) {
    team = roles.map(([name, role], i) => ({ name, role, model: models[[4, 4, 1, 0, 4, 1][i]] }));
    id = chatReady ? jobs[0]?.id || '' : ready && jobs[0]?.legacy ? '' : jobs[0]?.id || '';
  }
  if (chatReady && id && job()) {
    let lastTurn = threadJobs(rootOf(job()))[0];
    if (lastTurn.id !== id) {
      id = lastTurn.id;
      index = 0;
      idle = null;
    }
  }
  $('#history').innerHTML =
    '<option value="">Team samenstellen</option>' +
    jobs
      .map(
        (j) =>
          '<option value="' +
          j.id +
          '">' +
          j.state +
          ' · ' +
          esc(j.task.slice(0, 44)) +
          '</option>',
      )
      .join('');
  $('#history').value = id;
  if (job()?.state === 'Bezig' && (!job().team[index] || before !== 'Bezig'))
    index = Math.max(
      0,
      job().team.findIndex((a) => a.state === 'Bezig'),
    );
  if (job()?.state === 'Klaar' && before !== 'Klaar') index = job().team.length - 1;
  if (job()?.state === 'Fout' && before !== 'Fout')
    index = job().team.findIndex((a) => a.state === 'Fout');
  if (chatReady) sidebar();
  if (id || !previous) {
    let scroll = $('aside').scrollTop;
    render();
    if (previous) $('aside').scrollTop = scroll;
  }
  previous = s;
  stateTag = response.headers.get('etag') || '';
  window.dispatchEvent(new Event('universe:state'));
}
async function action(d) {
  if (sending) return;
  sending = true;
  $('#msg').textContent = '';
  try {
    if (d.op === 'start' || d.op === 'resume') {
      const manual = d.op === 'start' ? !d.auto : !job()?.council;
      if (
        !manual ||
        (d.team || job()?.team || []).some((a) => a.model.startsWith('gpt-')) ||
        d.model?.startsWith('gpt-')
      ) {
        const extra = await dailyChoice(d.op === 'start' ? 'default' : focused, {
          manual,
          force: manual,
        });
        if (!extra) return;
        Object.assign(d, extra);
      }
    }
    let r = await fetch(url + '/action', { method: 'POST', body: JSON.stringify(d) }),
      v = await r.json();
    if (!r.ok) {
      if (metering) inspectQuota();
      throw Error(v);
    }
    await load();
    if (d.op === 'create' || d.op === 'newChat') choose(v);
    if (d.op === 'start') {
      choose(v);
      $('#task').value = '';
    }
  } catch (e) {
    $('#msg').textContent = e.message;
  } finally {
    sending = false;
  }
}
$('#history').onchange = (e) => choose(e.target.value);
$('#new').onclick = () => choose('');
for (let k of ['name', 'role', 'model'])
  $('#' + k).oninput = (e) => {
    team[index][k] = k === 'model' ? models[e.target.value] : e.target.value;
    draw();
  };
$('#add').onclick = () => {
  index = team.length - 1;
  team.splice(index, 0, {
    name: 'Specialist',
    role: 'Werk een eigen invalshoek uit.',
    model: models[0],
  });
  render();
};
$('#remove').onclick = () => {
  team.splice(index, 1);
  index = 0;
  render();
};
$('#limit').innerHTML = limits(2);
$('#mode').onchange = render;
$('#access').onchange = () => {
  $('#rights').hidden = $('#access').value !== 'build';
  render();
};
$('#start').onclick = async () => {
  const request = $('#task').value.trim();
  if (selfRequest(request)) {
    await newStandalone();
    if (!job()?.standalone || !job().empty || $('#message').value.trim()) return;
    panel(true);
    $('#message').value = /^\/universe(?:\s|$)/i.test(request) ? request : '/universe ' + request;
    $('#message').dispatchEvent(new Event('input'));
    if (!$('#sendChat').disabled && !/^\/universe$/i.test(request)) $('#composer').requestSubmit();
    return;
  }
  const build = $('#access').value === 'build';
  if (!(await projectDesk.permission('default', build))) return;
  action({
    op: 'start',
    auto: automatic(),
    limit: Number($('#limit').value),
    memory: $('#memory').checked,
    build,
    approved: build,
    team,
    task: $('#task').value,
  });
};
window.projectDesk = window.projectDesk || {
  permission: async () => {
    alert(
      'De vorige Universe-server draait nog. Sluit de Universe-tabbladen en start de update nadat de server is afgesloten. Je tekst blijft bewaard tot je de tab sluit.',
    );
    return false;
  },
  controls() {},
  trace() {
    return '';
  },
  intake() {
    return '';
  },
  attach() {},
  selected() {
    return {};
  },
  reset() {},
};
let routeSettings = {};
function showRouting() {
  const mode = routeSettings.routes?.[rootOf(job())] || routeSettings.routing;
  if (mode) {
    $('#routeName').textContent = mode;
    if (document.activeElement !== $('#route')) $('#route').value = mode;
  }
}
$('#route').onchange = (e) =>
  action({ op: 'routing', id: rootOf(job()) || 'default', model: e.target.value });
$('#refresh').onclick = async () => {
  models = await (await fetch(url + '/models')).json();
  $('#found').textContent =
    models.filter((m) => m.startsWith('Ollama · ')).length + ' lokale modellen gevonden';
  render();
};
async function poll() {
  try {
    await load();
  } catch {
    $('#live').textContent = 'Offline · laatste meting';
  }
  setTimeout(poll, document.hidden ? 6000 : 1000);
}
fetch(url + '/models').finally(poll);

function studioReports(t) {
  const rounds = t.studio?.tests || [];
  return rounds
    .map(({ checks }, i) => {
      const passed = checks.filter((c) => c.pass).length;
      const pending = passed < checks.length;
      const show = pending && i === rounds.length - 1;
      const rows = checks.map(
        (c) =>
          '<li class="' +
          (c.pass ? 'rbPassed' : 'rbFailed') +
          '"><b>' +
          (c.pass ? '✓' : '×') +
          '</b> ' +
          esc(c.name) +
          (c.detail ? '<small>' + esc(c.detail) + '</small>' : '') +
          '</li>',
      );
      return (
        '<details class="rbSteps rbTests' +
        (pending ? ' rbNeedsWork' : '') +
        '"' +
        (show ? ' open' : '') +
        '><summary>Play · ronde ' +
        (i + 1) +
        ' · ' +
        passed +
        ' van ' +
        checks.length +
        ' geslaagd</summary><ul>' +
        rows.join('') +
        '</ul></details>'
      );
    })
    .join('');
}

// Slash suggestions only complete text. The existing submit handlers run commands.
function slashSuggestions(field, commands) {
  const menu = document.createElement('div');
  menu.id = field.id + '-commands';
  menu.className = 'slashMenu';
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', 'Commando’s');
  menu.setAttribute('popover', 'manual');
  menu.hidden = true;
  document.body.append(menu);
  field.setAttribute('aria-controls', menu.id);
  field.setAttribute('aria-autocomplete', 'list');
  let selected = 0,
    items = [];
  function close() {
    if (menu.matches(':popover-open')) menu.hidePopover();
    menu.hidden = true;
    field.removeAttribute('aria-activedescendant');
  }
  function place() {
    if (menu.hidden) return;
    const r = field.getBoundingClientRect();
    const above = r.top > Math.min(290, innerHeight / 2);
    menu.style.width = Math.max(0, Math.min(innerWidth - 16, Math.max(300, r.width))) + 'px';
    menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.maxHeight = Math.max(60, (above ? r.top : innerHeight - r.bottom) - 16) + 'px';
    menu.style.top = (above ? r.top - menu.offsetHeight - 6 : r.bottom + 6) + 'px';
  }
  function highlight(i) {
    selected = (i + items.length) % items.length;
    Array.from(menu.children).forEach((el, k) =>
      el.setAttribute('aria-selected', String(k === selected)),
    );
    const row = menu.children[selected];
    field.setAttribute('aria-activedescendant', row.id);
    row.scrollIntoView({ block: 'nearest' });
  }
  function choose(i) {
    const [name, , , example] = items[i];
    field.value = '/' + name + ' ' + (example || '');
    close();
    field.focus();
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function refresh() {
    const match = field.value.match(/^\s*\/([a-z0-9]*)( +)?$/i);
    if (!match || document.activeElement !== field) return close();
    const query = match[1].toLowerCase();
    items = match[2]
      ? commands
          .filter(([name]) => name === query)
          .flatMap(([name]) =>
            commandExamples[name].map((example) => [name, example, '↳', example]),
          )
      : commands.filter(([name]) => name.startsWith(query));
    if (!items.length) return close();
    menu.replaceChildren(
      ...items.map(([name, help, icon], i) => {
        const row = document.createElement('div');
        row.id = menu.id + '-' + name + '-' + i;
        row.setAttribute('role', 'option');
        row.innerHTML =
          '<span aria-hidden="true">' +
          icon +
          '</span><b>/' +
          name +
          '</b><small>' +
          help +
          '</small>';
        row.onmousedown = (e) => e.preventDefault();
        row.onclick = () => choose(i);
        return row;
      }),
    );
    menu.hidden = false;
    if (!menu.matches(':popover-open')) menu.showPopover();
    place();
    highlight(0);
  }
  field.addEventListener('input', refresh);
  field.addEventListener('focus', refresh);
  field.addEventListener('blur', close);
  field.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat && e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (menu.hidden || e.isComposing || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
      if (!['ArrowDown', 'ArrowUp', 'Escape', 'Tab', 'Enter'].includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === 'Escape') close();
      else if (e.key.startsWith('Arrow')) highlight(selected + (e.key === 'ArrowDown' ? 1 : -1));
      else choose(selected);
    },
    true,
  );
  window.addEventListener('resize', place);
  document.addEventListener('scroll', place, true);
}
const commandExamples = {
  tools: [''],
  skills: ['debugging', 'game design'],
  context7: ['/react/react useEffect cleanup', 'react useEffect'],
  design: [''],
  markdown: [''],
  stickman: ['B3 9:16', 'B1 16:9'],
  interview: ['Help me een Roblox-game te ontwerpen.', 'Stel vragen over mijn nieuwe website.'],
  onthoud: ['Ik wil uitleg in het Nederlands.', 'Mijn project gebruikt Luau.'],
  universe: ['Verbeter de zoekfunctie van het geheugen.', 'Maak de chat beter leesbaar op mobiel.'],
  canva: ['Maak een YouTube-thumbnail voor mijn game.', 'Ontwerp een verticale TikTok-cover.'],
};
const chatCommands = [
  ['tools', 'Controleer de lokale hulpmiddelen.', '⚙'],
  ['skills', 'Doorzoek de lokale skillcatalogus.', '⌕'],
  ['context7', 'Stuur een documentatievraag naar Context7.', '↗'],
  ['design', 'Meet kleuren in een screenshot met Design DNA.', '◈'],
  ['markdown', 'Lees de tekst van een bijgevoegd document.', '¶'],
  ['stickman', 'Bekijk het productieplan voor een videostijl en beeldverhouding.', '▷'],
  ['interview', 'Laat Universe eerst verduidelijkende vragen stellen.', '?'],
  ['onthoud', 'Bewaar een feit lokaal in het geheugen.', '◇'],
  ['universe', 'Geef een wijziging aan Universe zelf door.', '✧'],
  ['canva', 'Maak een ontwerp via Codex, zonder bijlagen.', '✎'],
];
slashSuggestions($('#message'), chatCommands);
slashSuggestions(
  $('#task'),
  chatCommands.filter(([name]) => name === 'interview' || name === 'universe'),
);
