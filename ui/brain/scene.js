// Universe • one 3D point field, projected together with its interactive annotations.
const createAtlasScene = ({ field, overlay, pick, tip, playing, progress, zoomChanged }) => {
  const ctx = overlay.getContext('2d'),
    tau = Math.PI * 2,
    { sin, cos, min, max, sqrt, abs, pow } = Math;
  const clamp = (n, lo, hi) => max(lo, min(hi, n));
  let seed = 127;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const hash = (s) => {
    let v = 2166136261;
    for (let i = 0; i < s.length; i++) v = Math.imul(v ^ s.charCodeAt(i), 16777619);
    return v >>> 0;
  };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const raw = atob(document.getElementById('cortex').textContent.trim());
  const count = raw.length / 3,
    extra = 2350,
    total = count + extra,
    n = total * 2;
  const core = new Float32Array(3 * n),
    tint = new Float32Array(4 * n);
  // Left lateral view, plus hindbrain and brainstem below the two cerebral hemispheres.
  for (let i = 0; i < total; i++) {
    const k = i * 3;
    if (i < count) {
      core[k] = -(raw.charCodeAt(k + 1) - 128) / 73;
      core[k + 1] = -(raw.charCodeAt(k + 2) - 128) / 73 - 0.07;
      const lateral = (raw.charCodeAt(k) - 128) / 73;
      // Leave the longitudinal fissure readable even with a sparse sample.
      const gap = Math.exp(-((lateral / 0.19) ** 2));
      core[k + 2] = (lateral < 0 ? -1 : 1) * (0.085 + 0.93 * Math.abs(lateral));
      core[k + 1] += 0.22 * gap * max(0, -core[k + 1]);
    } else if (i < count + 1800) {
      const t = tau * random(),
        v = 2 * random() - 1,
        r = sqrt(1 - v * v) * (0.96 + 0.04 * cos(v * 55));
      core[k] = 0.56 + 0.42 * r * cos(t) - 0.05 * v;
      core[k + 1] = 0.54 + 0.26 * v;
      core[k + 2] = 0.57 * r * sin(t);
    } else {
      const t = tau * random(),
        v = random(),
        r = 0.14 - 0.074 * v + 0.045 * sin(v * 6);
      core[k] = 0.14 + 0.15 * v + r * cos(t);
      core[k + 1] = 0.34 + 0.75 * v;
      core[k + 2] = r * sin(t);
    }
    const f = 0.67 + 0.36 * pow(random(), 0.39);
    for (let j = 0; j < 3; j++)
      core[3 * total + k + j] = core[k + j] * f + 0.023 * (random() - 0.5);
  }
  function forms(name, photo, size = n) {
    if (name === 'brain') return core;
    const p = new Float32Array(core.length);
    seed = 39;
    // Smooth elliptical sections of trunk, limbs, neck and head.
    const body = [
      [
        [-0.89, 0.001, 0.005, 0],
        [-0.86, 0.086, 0.093, 0],
        [-0.76, 0.112, 0.127, 0],
        [-0.68, 0.084, 0.093, 0],
        [-0.636, 0.048, 0.057, 0],
        [-0.59, 0.064, 0.064, 0],
        [-0.535, 0.218, 0.088, 0],
        [-0.45, 0.212, 0.12, 0],
        [-0.31, 0.158, 0.108, 0],
        [-0.205, 0.139, 0.094, 0],
        [-0.1, 0.176, 0.117, 0],
        [0.01, 0.164, 0.1, 0],
      ],
      [
        [-0.53, 0.043, 0.052, 0.175],
        [-0.48, 0.065, 0.074, 0.21],
        [-0.34, 0.051, 0.056, 0.25],
        [-0.19, 0.042, 0.049, 0.294],
        [-0.112, 0.045, 0.045, 0.318],
        [0.02, 0.03, 0.032, 0.361],
        [0.103, 0.04, 0.027, 0.384],
        [0.19, 0.021, 0.014, 0.398],
      ],
      [
        [-0.07, 0.087, 0.103, 0.091],
        [0.1, 0.08, 0.105, 0.093],
        [0.25, 0.066, 0.081, 0.098],
        [0.4, 0.052, 0.06, 0.103],
        [0.52, 0.059, 0.069, 0.115],
        [0.69, 0.041, 0.045, 0.125],
        [0.81, 0.033, 0.031, 0.13],
        [0.86, 0.048, 0.116, 0.14],
        [0.89, 0.049, 0.103, 0.14],
      ],
    ];
    for (let i = 0; i < size; i++) {
      const k = i * 3,
        t = tau * ((i * 0.61803398875 + 0.19) % 1),
        u = (i * 0.41421356237 + 0.37) % 1,
        v = (i * 0.73205080757 + 0.23) % 1,
        r = sqrt(u);
      let x, y, z;
      if (name === 'planet') {
        const a = 2 * u - 1,
          b = sqrt(1 - a * a),
          radius = 0.89 - 0.24 * pow(v, 11);
        x = b * cos(t) * radius;
        y = a * radius;
        z = b * sin(t) * radius;
        if (i % 5 === 0) {
          const belt = 1.07 + 0.38 * v;
          x = cos(t) * belt;
          z = sin(t) * belt;
          y = 0.17 * z - 0.25 * x + random() * 0.04;
        }
      } else if (name === 'galaxy') {
        const a = ((i % 4) * tau) / 4 + r * 5.7 + ((random() - 0.5) * 0.22) / max(0.16, r);
        x = 1.4 * r * cos(a);
        z = 1.24 * r * sin(a);
        y = 0.48 * z - 0.18 * x + (v - 0.5) * (0.4 - 0.28 * r);
      } else if (name === 'hole') {
        const a = 0.39 + pow(u, 1.8) * 1.02;
        x = a * cos(t);
        z = a * sin(t);
        y = 0.175 * z + (v - 0.5) * 0.052;
        if (z < 0) y -= 0.33 * Math.exp(-x * x * 3.1);
        if (i % 3 === 0) {
          x = a * 0.97 * cos(t);
          y = a * sin(t) * 0.98;
          z = (v - 0.5) * 0.185;
        }
        if (x * x + y * y < 0.133 && z < 0.1) y -= 0.32;
        y += x * 0.155;
      } else if (name === 'body') {
        const side = random() > 0.5 ? 1 : -1,
          which = v < 0.47 ? 0 : v < 0.67 ? 1 : 2,
          b = body[which];
        y = b[0][0] + u * (b.at(-1)[0] - b[0][0]);
        let j = 1;
        while (b[j][0] < y) j++;
        const a = b[j - 1],
          m = b[j],
          d = (y - a[0]) / (m[0] - a[0]);
        const mix = (h) => a[h] * (1 - d) + m[h] * d;
        x = side * mix(3) + cos(t) * mix(1);
        z = sin(t) * mix(2) + (which === 2 && y > 0.82 ? 0.05 : 0);
        x *= 1.24;
        y *= 1.12;
        z *= 1.1;
      } else {
        const j = Math.floor((random() * photo.length) / 3) * 3;
        x = photo[j] + (random() - 0.5) * 0.009;
        y = photo[j + 1] + (random() - 0.5) * 0.009;
        z = photo[j + 2] + (random() - 0.5) * 0.04;
      }
      p[k] = x;
      p[k + 1] = y;
      p[k + 2] = z;
    }
    return p;
  }
  const rgb = (c) => [
    parseInt(c.slice(1, 3), 16),
    parseInt(c.slice(3, 5), 16),
    parseInt(c.slice(5, 7), 16),
  ];
  let from = core,
    to = core,
    current = 'brain',
    transition = 1,
    agents = [],
    records = [],
    links = [],
    indexByKey = new Map(),
    sprites = new Map();
  let width = 0,
    height = 0,
    ratio = 1,
    scale = 0,
    centerX = 0,
    centerY = 0,
    pitch = 0,
    yaw = -0.18;
  let zoom = 1,
    target = 1,
    panX = 0,
    panY = 0,
    toX = 0,
    toY = 0,
    velocity = 0;
  let pins = [],
    hud = [],
    hover = null,
    selection = '',
    role = '',
    matching = null,
    focusItem = null;
  let leftEdge = 0,
    rightEdge = 0,
    headRoom = 0;
  let previous = 0,
    time = 0,
    dirty = true,
    opt = { motion: !reduced.matches, labels: true, links: true },
    visible = true,
    active = new Set();
  let growth = null,
    limit = 0,
    raf = 0,
    detail = 1,
    frames = 0,
    cost = 0,
    drag = null,
    learned = [];
  const glyph = {
    Frontend: 'M-6 -5H6V5H-6Z M-6 -2H6 M-2 -2V5',
    Backend: 'M-6 -5H6V-1H-6Z M-6 1H6V5H-6Z M-4 -3H-3 M-4 3H-3',
    'AI-ontwikkeling': 'M-4 -4H4V4H-4Z M-2 -7V-4 M2 -7V-4 M-2 4V7 M2 4V7 M-7 0H-4 M4 0H7 M-1 -1H1V1H-1Z',
    Beveiliging: 'M-5 -1H5V6H-5Z M-3 -1V-3A3 3 0 0 1 3 -3V-1 M0 2V3',
    Roblox: 'M-4 -7L7 -4 4 7 -7 4Z M-1 -2L2 -1 1 2 -2 1Z',
    Integratie: 'M-2 -1L1 -4A3 3 0 0 1 5 0L3 2 M2 1L-1 4A3 3 0 0 1 -5 0L-3 -2 M-2 2L2 -2',
    Architect: 'M0 -7L6 -3V3L0 7 -6 3V-3Z M-6 -3L0 1 6 -3 M0 1V7',
    Onderzoeker: 'M3 -2A5 5 0 1 1 -7 -2A5 5 0 1 1 3 -2 M2 2L6 6',
    Gegevensbeheer: 'M-5 -4A5 2 0 1 0 5 -4A5 2 0 1 0 -5 -4V4A5 2 0 0 0 5 4V-4 M-5 0A5 2 0 0 0 5 0',
    Optimalisatie: 'M-6 4A7 7 0 1 1 6 4 M0 2L4 -3 M-2 4H2',
    Toegankelijkheid: 'M-6 -2L0 -1 6 -2 M0 -1V2L-4 6 M0 2L4 6 M-1 -5A1 1 0 1 1 1 -5A1 1 0 1 1 -1 -5',
    Jij: 'M0 -7L7 0 0 7 -7 0Z M-2 0L0 -2 2 0 0 2Z',
    Developer: 'M-3 -4L-7 0 -3 4 M3 -4L7 0 3 4 M2 -6L-2 6',
    Designer: 'M-6 -4L6 -4 0 7Z M-3 -4L0 0 3 -4',
    Commander: 'M-7 5L0 -7 7 5 0 2Z M0 -5L0 2',
    Manager: 'M-6 4L-6 -4 6 -4 6 4Z M-3 -1L3 -1 M-3 2L1 2',
    Tester: 'M-6 -4L0 -6 6 -4 5 3 0 7 -5 3Z M-3 0L-1 2 3 -2',
    Analist: 'M-6 5L-6 0 M-2 5L-2 -5 M2 5L2 -2 M6 5L6 -6',
    Reviewer: 'M-6 -5L-1 -5 0 -3 1 -5 6 -5 6 5 1 5 0 6 -1 5 -6 5Z M0 -3L0 5',
    Assistent: 'M-7 0L-2 -2 0 -7 2 -2 7 0 2 2 0 7 -2 2Z',
  };
  function monogram(id) {
    const language = id.replace(/ Developer$/, '');
    const short = { Python:'Py', JavaScript:'JS', TypeScript:'TS', Luau:'Lu', HTML:'<>', CSS:'#', Rust:'Rs', Angular:'A', React:'Re', 'C++':'++' };
    return Object.hasOwn(short, language) ? short[language] : language.slice(0, 2);
  }
  // Pick well-spaced sites on the actual cortex. Each new site splits an existing region.
  const sites = [],
    nearest = new Float32Array(total).fill(Infinity),
    paths = new Map();
  function site(slot) {
    while (sites.length <= slot) {
      let best = 0,
        far = -1;
      const prev = sites.at(-1);
      for (let i = 0; i < total; i++) {
        const k = 3 * i;
        if (prev)
          nearest[i] = min(
            nearest[i],
            (core[k] - prev[0]) ** 2 +
              (core[k + 1] - prev[1]) ** 2 +
              0.48 * (core[k + 2] - prev[2]) ** 2,
          );
        if (nearest[i] > far) {
          far = nearest[i];
          best = i;
        }
      }
      sites.push(Array.from(core.slice(best * 3, best * 3 + 3)));
    }
    return sites[slot];
  }
  // A convex spline through a role's own memories stays inside its 3D partition.
  // The same weights work during a morph. A newly assigned territory invalidates old paths.
  function agentPosition(g) {
    if (current === 'picture') return project(hash(g.id) % total);
    const sites = g.memories;
    if (!sites.length) return [originX, originY, 0];
    let count = sites.length;
    if (growth) {
      let lo = 0,
        hi = count;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (sites[mid].i < limit) lo = mid + 1;
        else hi = mid;
      }
      count = lo;
    }
    g.placed = count > 0;
    if (!count) return [originX, originY, 0];
    if (count === 1) {
      const only = sites[0];
      return project(only.pos, only.dx, only.dy, only.dz);
    }
    const next = (prev, other) => {
      // Uniform choice without retrying, including territories of just two or three points.
      if (count === 2) return 1 - prev;
      let i = Math.floor(Math.random() * (count - (other === undefined ? 1 : 2)));
      if (i >= (other === undefined ? prev : min(prev, other))) i++;
      if (other !== undefined && i >= max(prev, other)) i++;
      return i;
    };
    let flight = paths.get(g.id);
    if (!flight || flight.owner !== g.territory || max(flight.a, flight.b, flight.c) >= count) {
      const b = Math.floor(Math.random() * count),
        a = next(b);
      flight = {
        owner: g.territory,
        a,
        b,
        c: next(b, a),
        last: time,
        f: Math.random() * 0.38,
        duration: 1.9 + Math.random() * 2.2,
      };
      paths.set(g.id, flight);
    }
    const elapsed = clamp(time - flight.last, 0, 0.1);
    flight.last = time;
    if (opt.motion && hover !== g && focusItem !== g && (!growth || !growth.paused)) {
      flight.f += elapsed / flight.duration;
      if (flight.f >= 1) {
        flight.f -= 1;
        flight.a = flight.b;
        flight.b = flight.c;
        flight.c = next(flight.b, flight.a);
        flight.duration = 1.9 + Math.random() * 2.2;
      }
    }
    const s = flight.f,
      wa = 0.5 * (1 - s) ** 2,
      wc = 0.5 * s * s;
    const a = sites[flight.a],
      b = sites[flight.b],
      c = sites[flight.c];
    const offset = (k, drift) => {
      const x = 3 * a.pos + k,
        y = 3 * b.pos + k,
        z = 3 * c.pos + k;
      return (
        (1 - t) * (wa * (from[x] - from[y]) + wc * (from[z] - from[y])) +
        t * (wa * (to[x] - to[y]) + wc * (to[z] - to[y])) +
        wa * a[drift] +
        (1 - wa - wc) * b[drift] +
        wc * c[drift]
      );
    };
    return project(b.pos, offset(0, 'dx'), offset(1, 'dy'), offset(2, 'dz'));
  }
  let paletteKey = '',
    modal = false,
    hoverSpeed = 1;
  // Sample the anatomical mesh in XYZ. Never create extra visible records.
  const slots = [];
  function brainSlots() {
    if (slots.length) return slots;
    const halves = [[], []],
      used = new Uint8Array(total);
    for (let i = 0; i < total; i++) halves[Number(core[i * 3 + 2] >= 0)].push(i);
    // Seed the extremities, then fill the largest remaining 3D gaps.
    const nearest = new Float32Array(total).fill(Infinity);
    let last = 0;
    for (let j = 0; j < min(512, total); j++) {
      const k = 3 * last,
        x = core[k],
        y = core[k + 1],
        z = core[k + 2];
      let best = -1,
        idx = -1;
      for (let i = 0; i < total; i++) {
        if (used[i]) continue;
        const a = 3 * i,
          dx = core[a] - x,
          dy = core[a + 1] - y,
          dz = core[a + 2] - z;
        if (j) nearest[i] = min(nearest[i], dx * dx + dy * dy + dz * dz);
        if (core[a + 2] >= 0 !== !!(j % 2)) continue;
        const weight = i >= count + 1800 ? 2.45 : i >= count ? 1.32 : 1;
        const d = j ? nearest[i] * weight : -core[a];
        if (d > best) {
          best = d;
          idx = i;
        }
      }
      if (idx < 0) break;
      used[idx] = 1;
      slots.push(idx);
      last = idx;
    }
    // Alternate sides at finer resolutions without a quadratic pass.
    const tails = [[], []];
    for (const density of [5, 10, 20, 40, 80, 160, 0]) {
      const seen = new Set();
      for (let side = 0; side < 2; side++)
        for (const i of halves[side]) {
          const a = 3 * i,
            key =
              (Math.floor(core[a] * density) * 512 + Math.floor(core[a + 1] * density)) * 512 +
              Math.floor(core[a + 2] * density);
          if (!used[i] && (!density || !seen.has(key))) {
            used[i] = 1;
            tails[side].push(i);
          }
          seen.add(key);
        }
    }
    for (let i = 0; i < max(tails[0].length, tails[1].length); i++)
      for (const side of tails) if (i < side.length) slots.push(side[i]);
    return slots;
  }
  // Divide the same balanced sample into contiguous territories, weighted by row count.
  function regionCut(names, buckets, ids, mesh, preferred) {
    // Split on the longest physical dimension, including depth. Split by
    // population so a large contributor doesn't flatten the smaller regions.
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (const id of ids)
      for (let k = 0; k < 3; k++) {
        const v = mesh[id * 3 + k];
        lo[k] = min(lo[k], v);
        hi[k] = max(hi[k], v);
      }
    let axis = preferred,
      mid = 1,
      cut = 0,
      part = 0;
    for (let k = 0; k < 3; k++) if (hi[k] - lo[k] > hi[axis] - lo[axis]) axis = k;
    for (let i = 1; i < names.length; i++) {
      part += buckets.get(names[i - 1]).length;
      if (abs(ids.length - 2 * part) < abs(ids.length - 2 * cut)) {
        mid = i;
        cut = part;
      }
    }
    ids.sort((a, b) => mesh[3 * a + axis] - mesh[3 * b + axis] || a - b);
    return { mid, cut };
  }
  function territories(data, previous = new Map()) {
    const buckets = new Map(),
      positions = new Map(),
      points = brainSlots();
    for (const row of data) {
      if (!buckets.has(row.agent)) buckets.set(row.agent, []);
      buckets.get(row.agent).push(row);
    }
    function split(names, ids, axis) {
      if (!names.length) return;
      if (names.length === 1) {
        const rows = buckets.get(names[0]).sort((a, b) => a.key.localeCompare(b.key));
        // Keep occupied slots whenever the new colour boundary still contains them.
        const available = new Map();
        for (const id of ids) available.set(id, (available.get(id) || 0) + 1);
        for (const { key } of rows) {
          const old = previous.get(key)?.pos;
          if (!available.get(old)) continue;
          positions.set(key, old);
          available.set(old, available.get(old) - 1);
        }
        const free = [];
        for (const [id, n] of available) for (let i = 0; i < n; i++) free.push(id);
        free.sort((a, b) => b - a);
        for (const { key } of rows) if (!positions.has(key)) positions.set(key, free.pop());
        return;
      }
      const { mid, cut } = regionCut(names, buckets, ids, core, axis);
      split(names.slice(0, mid), ids.slice(0, cut), 1 - axis);
      split(names.slice(mid), ids.slice(cut), 1 - axis);
    }
    split(
      [...buckets.keys()].sort(),
      data.map((_, i) => points[i % total]),
      0,
    );
    return positions;
  }
  // Reuse each row's stable index through the morph. Partition the destination
  // with the same weighted splits so every agent stays in one region.
  // Cache only the four deterministic layouts for this exact set of territories.
  const layouts = new Map();
  let idleLayout, startScale = 0;
  function fitShape(name) {
    if (name === 'brain') return core;
    if (layouts.has(name)) return layouts.get(name);
    const shapeMesh = forms(name, null, min(total, records.length));
    const mesh = core.slice(),
      buckets = new Map();
    for (const item of records) {
      if (!buckets.has(item.group.id)) buckets.set(item.group.id, []);
      buckets.get(item.group.id).push(item.pos);
    }
    function place(names, ids, axis) {
      if (!names.length) return;
      if (names.length === 1) {
        const slots = buckets.get(names[0]).sort((a, b) => a - b);
        ids.forEach((id, i) => mesh.set(shapeMesh.subarray(id * 3, id * 3 + 3), slots[i] * 3));
        return;
      }
      const { mid, cut } = regionCut(names, buckets, ids, shapeMesh, axis);
      place(names.slice(0, mid), ids.slice(0, cut), 1 - axis);
      place(names.slice(mid), ids.slice(cut), 1 - axis);
    }
    place(
      [...buckets.keys()].sort(),
      records.map((_, i) => i % total),
      name === 'body' ? 1 : 0,
    );
    layouts.set(name, mesh);
    return mesh;
  }
  function prepareLayouts() {
    if (!window.requestIdleCallback || idleLayout || !visible || document.hidden || !records.length)
      return;
    const next = ['planet', 'galaxy', 'body', 'hole'].find((name) => !layouts.has(name));
    if (!next) return;
    idleLayout = window.requestIdleCallback((deadline) => {
      idleLayout = null;
      if (!visible || document.hidden || !records.length) return;
      if (transition < 1 || deadline.timeRemaining() <= 8) return;
      fitShape(next);
      prepareLayouts();
    });
  }
  let lastPulse;
  function populate(data, groups, connections, born) {
    const before = new Map(agents.map((g) => [g.id, g]));
    const now = performance.now();
    if (born?.size) {
      clearTimeout(lastPulse);
      lastPulse = setTimeout(invalidate, 4100);
    }
    const grouped = new Map();
    agents = groups.map((g, i) => {
      const idx = i % 12;
      const a = site(i);
      const ag = {
        ...g,
        rgb: rgb(g.color),
        i,
        icon: Object.hasOwn(glyph, g.id) ? new Path2D(glyph[g.id]) : null,
        mark: monogram(g.id),
        anchor: a,
        pref: [-1, 1, -1, 1, 1, -1, 1, -1, 1, -1, -1, 1][idx],
      };
      grouped.set(g.id, ag);
      return ag;
    });
    // Palette is independent of task count so rotations and incoming jobs stay stable.
    const palette = agents.length ? agents : [{ anchor: site(0), rgb: [133, 159, 192] }];
    const key = palette.map((g) => g.rgb.join(',')).join('|');
    if (paletteKey !== key) {
      paletteKey = key;
      seed = 33;
      for (let i = 0; i < total; i++) {
        const k = 3 * i,
          x = core[k],
          y = core[k + 1],
          z = core[k + 2];
        let best = Infinity,
          second = Infinity,
          first,
          other;
        for (const g of palette) {
          const a = g.anchor,
            d = (x - a[0]) ** 2 + (y - a[1]) ** 2 + 0.48 * (z - a[2]) ** 2;
          if (d < best) {
            second = best;
            other = first;
            best = d;
            first = g;
          } else if (d < second) {
            other = g;
            second = d;
          }
        }
        other ??= first;
        const mix = 0.28 * max(0, 1 - 5 * (second - best));
        const whiten = 0.05 + 0.56 * random() ** 3;
        for (let b = 0; b < 2; b++) {
          const l = (i + b * total) * 4;
          for (let j = 0; j < 3; j++)
            tint[l + j] =
              ((first.rgb[j] * (1 - mix) + other.rgb[j] * mix) / 255) * (1 - whiten) + whiten;
          tint[l + 3] = (b ? 0.12 : 0.26) + random() ** 3.8 * (b ? 0.55 : 0.74);
        }
      }
      sprites.clear();
      updateGL();
    }
    const positions = territories(data, indexByKey);
    records = data.map((row, i) => {
      const h = hash(row.key),
        group = grouped.get(row.agent);
      const pos = positions.get(row.key);
      const arrival = born?.has(row.key)
        ? { start: now, batch: born.size }
        : indexByKey.get(row.key)?.arrival;
      return {
        row,
        group,
        h,
        i,
        pos,
        arrival,
        dx: ((h % 277) / 277 - 0.5) * 0.014,
        dy: ((h % 311) / 311 - 0.5) * 0.014,
        dz: ((h % 303) / 303 - 0.5) * 0.025,
      };
    });
    for (const g of agents) g.memories = [];
    for (const item of records) item.group.memories.push(item);
    for (const g of agents) {
      g.territory = g.memories.map((r) => r.pos).join(',');
      g.placed = !!g.memories.length;
      // Remap the current flight to the same three memories when another point arrives.
      const flight = paths.get(g.id),
        prev = before.get(g.id);
      if (
        !growth &&
        flight &&
        prev &&
        flight.owner === prev.territory &&
        flight.owner !== g.territory
      ) {
        const remap = [flight.a, flight.b, flight.c].map((i) =>
          g.memories.findIndex((m) => m.row.key === prev.memories[i]?.row.key),
        );
        if (remap.every((i) => i >= 0))
          [flight.a, flight.b, flight.c, flight.owner] = [...remap, g.territory];
      }
    }
    for (const id of paths.keys()) if (!grouped.get(id)?.placed) paths.delete(id);
    if (
      agents.length !== before.size ||
      agents.some((g) => before.get(g.id)?.territory !== g.territory)
    ) layouts.clear();
    if (current !== 'picture') to = fitShape(current);
    prepareLayouts();
    indexByKey = new Map(records.map((r) => [r.row.key, r]));
    links = connections;
    hover = null;
    focusItem = focusItem?.row ? indexByKey.get(focusItem.row.key) : grouped.get(focusItem?.id);
    limit = records.length;
    dirty = true;
  }
  // A single draw call for the fine dust. Software rendering stays available without WebGL.
  let gl = field.getContext('webgl', {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: false,
    powerPreference: 'low-power',
  });
  let fallback,
    program,
    buffers = {},
    u = {};
  const vert =
    'attribute vec3 a,b; attribute vec4 shade; uniform mat3 rotation; uniform vec2 size,center; uniform float scale,phase,pixel,alpha; varying vec4 c; void main(){' +
    'vec3 v=rotation*mix(a,b,phase);float d=4./(4.-.68*v.z);vec2 p=(center+scale*d*v.xy)/size;gl_Position=vec4((2.*p-1.)*vec2(1.,-1.),0.,1.);' +
    'float light=(.62+.44*v.z)*shade.w;gl_PointSize=clamp(pixel*(1.22+1.7*shade.w)*d*pow(scale/340.,.56),1.,7.*pixel);c=vec4(shade.xyz,clamp(alpha*light,0.,1.));}';
  const frag =
    'precision mediump float; varying vec4 c; void main(){vec2 r=gl_PointCoord-.5;float q=max(0.,1.-4.*dot(r,r));gl_FragColor=vec4(c.rgb,c.a*q*q);}';
  function setupGL() {
    if (!gl) {
      fallback = field.getContext('2d', { alpha: false });
      return;
    }
    program = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vert],
      [gl.FRAGMENT_SHADER, frag],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    for (const key of ['a', 'b', 'shade']) {
      const loc = gl.getAttribLocation(program, key);
      buffers[key] = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[key]);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, key === 'shade' ? 4 : 3, gl.FLOAT, false, 0, 0);
    }
    for (const key of ['rotation', 'size', 'center', 'scale', 'phase', 'pixel', 'alpha'])
      u[key] = gl.getUniformLocation(program, key);
    updateGL();
  }
  function updateGL() {
    if (!gl || current !== 'picture') return;
    for (const [key, arr] of [
      ['a', from],
      ['b', to],
      ['shade', tint],
    ]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[key]);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    }
  }
  function software() {
    const next = field.cloneNode(false);
    field.replaceWith(next);
    field = next;
    gl = null;
    fallback = next.getContext('2d', { alpha: false });
    dirty = true;
  }
  try {
    setupGL();
  } catch {
    software();
  }
  field.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    software();
  });
  let matrix = new Float32Array(9);
  let t = 1,
    originX = 0,
    originY = 0;
  let orbitTime = 0;
  // Compose manual view controls with an intrinsic rotation in model space.
  // The planet belt and spiral keep their inclination throughout an orbit.
  function atlasRotation(m, shape, seconds, yaw, pitch) {
    const u = seconds;
    let spin = 0,
      nx = 0,
      nz = 0;
    if (shape === 'planet' || shape === 'galaxy') {
      const spiral = shape === 'galaxy';
      nx = spiral ? 0.18 : 0.25;
      nz = spiral ? -0.48 : -0.17;
      spin = spiral ? 0.102 * u + 0.045 * sin(0.37 * u) : 0.077 * u;
      pitch += (spiral ? -0.075 : 0.054) * sin(0.21 * u);
    } else if (shape === 'brain') {
      spin = 0.076 * u + 0.12 * sin(0.29 * u) + 0.035 * sin(0.51 * u);
      pitch += 0.105 * sin(0.24 * u) + 0.034 * sin(0.39 * u);
    } else if (shape === 'body') {
      spin = 0.74 * sin(0.17 * u) + 0.065 * sin(0.43 * u);
      pitch += 0.038 * sin(0.32 * u);
    } else if (shape === 'hole') {
      spin = 0.32 * sin(0.23 * u) + 0.07 * sin(0.46 * u);
      pitch += 0.13 * sin(0.31 * u);
    } else if (shape === 'picture') {
      spin = 0.042 * sin(0.29 * u);
      pitch += 0.021 * sin(0.37 * u);
    }
    const inv = 1 / Math.hypot(nx, 1, nz),
      x = nx * inv,
      y = inv,
      z = nz * inv;
    const c = cos(spin),
      s = sin(spin),
      k = 1 - c;
    const cy = cos(yaw),
      sy = sin(yaw),
      cp = cos(pitch),
      sp = sin(pitch);
    function column(i, a, b, d) {
      const depth = cy * d - sy * a;
      m[i] = cy * a + sy * d;
      m[i + 1] = cp * b - sp * depth;
      m[i + 2] = sp * b + cp * depth;
    }
    column(0, c + k * x * x, k * y * x + s * z, k * z * x - s * y);
    column(3, k * x * y - s * z, c + k * y * y, k * z * y + s * x);
    column(6, k * x * z + s * y, k * y * z - s * x, c + k * z * z);
  }
  function transform() {
    atlasRotation(matrix, current, orbitTime, yaw, pitch);
  }
  function project(pos, dx = 0, dy = 0, dz = 0) {
    const k = 3 * pos,
      f = 1 - t,
      m = matrix;
    const x = from[k] * f + to[k] * t + dx,
      y = from[k + 1] * f + to[k + 1] * t + dy,
      z = from[k + 2] * f + to[k + 2] * t + dz;
    const d = x * m[2] + y * m[5] + z * m[8],
      size = (scale * 4) / (4 - 0.68 * d);
    return [
      originX + (x * m[0] + y * m[3] + z * m[6]) * size,
      originY + (x * m[1] + y * m[4] + z * m[7]) * size,
      d,
    ];
  }
  function knowledgeFraction() {
    const points = growth ? limit : records.length;
    return current === 'brain' ? 1 - Math.pow(1 + points / 100, -0.55) : 1;
  }
  function dust() {
    const pointSize = current === 'brain' ? 1.21 : 1;
    const alpha =
      (current === 'brain' ? 0.54 + 0.32 * knowledgeFraction() : 1) *
      (matching || role || selection ? 0.48 : 1) *
      (growth ? 0.34 + (0.66 * limit) / max(1, records.length) : 1);
    if (gl) {
      gl.viewport(0, 0, field.width, field.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniformMatrix3fv(u.rotation, false, matrix);
      gl.uniform2f(u.size, width, height);
      gl.uniform2f(u.center, originX, originY);
      gl.uniform1f(u.scale, scale);
      gl.uniform1f(u.phase, t);
      gl.uniform1f(u.pixel, ratio * pointSize);
      gl.uniform1f(u.alpha, alpha * 1.57);
      gl.drawArrays(gl.POINTS, 0, detail < 0.68 ? Math.max(total, Math.floor(n * 0.72)) : n);
    } else {
      const c = fallback;
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.globalAlpha = 1;
      c.fillStyle = '#000';
      c.fillRect(0, 0, width, height);
      const m = matrix,
        s = scale / 330;
      if (!sprites.has('colors'))
        sprites.set(
          'colors',
          Array.from(
            { length: n },
            (_, i) =>
              'rgb(' + [0, 1, 2].map((j) => Math.floor(255 * tint[i * 4 + j])).join(',') + ')',
          ),
        );
      const colors = sprites.get('colors'),
        level = detail < 0.68 ? 3 : 2;
      for (let i = 0; i < n; i += level) {
        const j = i * 4,
          a = tint[j + 3],
          k = i * 3;
        if (a < 0.165) continue;
        const x = from[k] * (1 - t) + to[k] * t,
          y = from[k + 1] * (1 - t) + to[k + 1] * t,
          z = from[k + 2] * (1 - t) + to[k + 2] * t;
        const d = x * m[2] + y * m[5] + z * m[8],
          r = (scale * 4) / (4 - 0.68 * d);
        const px = originX + (x * m[0] + y * m[3] + z * m[6]) * r,
          py = originY + (x * m[1] + y * m[4] + z * m[7]) * r;
        if (px < 0 || py < 0 || px > width || py > height) continue;
        const w = pointSize * clamp((0.55 + a * 0.95) * sqrt(s), 0.85, 4);
        c.fillStyle = colors[i];
        c.globalAlpha = clamp(a * (0.58 + 0.39 * d) * alpha, 0, 1);
        c.fillRect(px, py, w, w);
      }
    }
  }
  // Composite a steady memory once per colour instead of issuing three draws per frame.
  function memoryDot(group) {
    if (group.dot) return group.dot;
    const tile = document.createElement('canvas');
    tile.width = tile.height = 48;
    const pen = tile.getContext('2d');
    const halo = pen.createRadialGradient(24, 24, 4, 24, 24, 24);
    halo.addColorStop(0, group.color + '45');
    halo.addColorStop(0.45, group.color + '13');
    halo.addColorStop(1, group.color + '00');
    pen.fillStyle = halo;
    pen.fillRect(0, 0, 48, 48);
    pen.fillStyle = group.color;
    pen.beginPath();
    pen.arc(24, 24, 4.5, 0, tau);
    pen.fill();
    pen.globalCompositeOperation = 'lighter';
    pen.fillStyle = '#ffffff88';
    pen.beginPath();
    pen.arc(23, 23, 1.5, 0, tau);
    pen.fill();
    group.dot = tile;
    return tile;
  }
  function glow(x, y, r, c, a) {
    if (!sprites.has(c)) {
      const can = document.createElement('canvas');
      can.width = can.height = 120;
      const c2 = can.getContext('2d'),
        g = c2.createRadialGradient(60, 60, 0, 60, 60, 60);
      for (const [s, v] of [
        [0, 'f0'],
        [0.065, 'aa'],
        [0.22, '55'],
        [0.5, '1c'],
        [1, '00'],
      ])
        g.addColorStop(s, c + v);
      c2.fillStyle = g;
      c2.fillRect(0, 0, 120, 120);
      sprites.set(c, can);
    }
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.drawImage(sprites.get(c), x - r, y - r, 2 * r, 2 * r);
  }
  function path(x, y, a, b, c, d, stroke, alpha, size = 1) {
    ctx.strokeStyle = stroke;
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(a, b);
    ctx.lineTo(c, d);
    ctx.stroke();
  }
  function circle(x, y, r, fill, alpha = 1, stroke = null) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }
  }
  const font = 'ui-monospace, "Cascadia Mono", Consolas, monospace';
  function arc(a, b, color, amount, travelling, transfer = false) {
    const ax = a.x,
      ay = a.y,
      bx = b.x,
      by = b.y;
    const dx = bx - ax,
      dy = by - ay,
      mx = (ax + bx) / 2 + dy * 0.11,
      my = (ay + by) / 2 - dx * 0.11;
    if (transfer) {
      const beam = ctx.createLinearGradient(ax, ay, bx, by);
      beam.addColorStop(0, color);
      beam.addColorStop(0.52, '#d7faff');
      beam.addColorStop(1, b.color);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(mx, my, bx, by);
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = beam;
      ctx.lineWidth = 7;
      ctx.stroke();
      color = beam;
    }
    ctx.globalAlpha = amount;
    ctx.strokeStyle = color;
    ctx.lineWidth = transfer ? 1.8 : color === '#cefff9' ? 1.9 : 0.85;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(mx, my, bx, by);
    ctx.stroke();
    if (travelling && opt.motion) {
      const v = (time * 0.38 + (a.i || 0) * 0.09) % 1,
        f = 1 - v;
      const x = f * f * ax + 2 * f * v * mx + v * v * bx,
        y = f * f * ay + 2 * f * v * my + v * v * by;
      if (transfer) {
        for (let i = 1; i <= 12; i++) {
          const k = v - i * 0.009,
            l = 1 - k;
          if (k < 0) break;
          circle(
            l * l * ax + 2 * l * k * mx + k * k * bx,
            l * l * ay + 2 * l * k * my + k * k * by,
            2 - i * 0.095,
            '#adf7ff',
            1 - i / 13,
          );
        }
      }
      glow(x, y, transfer ? 19 : 10, transfer ? b.color : color, 0.8);
      circle(x, y, transfer ? 2.6 : 1.3, '#fff');
    }
  }
  function collide(x, y, w, h, regions) {
    return regions.some(
      (r) => x <= r.right + 4 && x + w >= r.left - 4 && y <= r.bottom + 3 && y + h >= r.top - 3,
    );
  }
  function tag(g, regions, dim) {
    const compact = width < 630 || height < 385,
      tx = g.x,
      ty = g.y;
    if (!opt.labels) return;
    if (!Number.isFinite(tx + ty)) return;
    const color = g.color,
      name = g.id,
      sub = g.busy ? 'Actief' : g.subtitle;
    const size = compact ? 10 : width > 1360 ? 13 : 12;
    ctx.font = '600 ' + size + 'px ' + font;
    const nameFont = ctx.font;
    const nameWidth = ctx.measureText(name).width;
    if (!compact) ctx.font = size - 2 + 'px ' + font;
    const subWidth = compact ? 0 : ctx.measureText(sub).width + 8;
    ctx.font = nameFont;
    const w = Math.ceil(max(nameWidth, subWidth)) + 4;
    const h = compact ? 16 : 33;
    for (const [side, v] of [
      [g.pref, -1],
      [g.pref, 1],
      [-g.pref, -1],
      [-g.pref, 1],
      [g.pref, -1.7],
      [-g.pref, 1.7],
      [g.pref, 1.7],
      [-g.pref, -1.7],
    ]) {
      const distance = g.busy ? 27 : compact ? 16 : 21;
      const ex = Math.round(tx + side * distance),
        ey = Math.round(ty + v * distance);
      const left = side > 0 ? ex : ex - w,
        top = ey - 16;
      if (
        left < leftEdge ||
        left + w > rightEdge ||
        top < headRoom ||
        top + h > height - (height > 340 ? 64 : 32) ||
        collide(left, top, w, h, regions)
      )
        continue;
      const rect = { left, top, right: left + w, bottom: top + h, item: g };
      regions.push(rect);
      hud.push(rect);
      path(
        tx + side * 9,
        ty + Math.sign(v) * 8,
        ex,
        ey,
        left + (side > 0 ? w : 0),
        ey,
        color,
        dim ? 0.25 : 0.76,
        0.8,
      );
      ctx.fillStyle = '#020304';
      ctx.globalAlpha = dim ? 0.28 : 0.93;
      ctx.fillRect(left, top, w, h);
      ctx.globalAlpha = dim ? 0.42 : 1;
      ctx.fillStyle = '#f2f5fc';
      ctx.textAlign = side > 0 ? 'left' : 'right';
      const x = side > 0 ? left + 2 : left + w - 2;
      ctx.fillText(name, x, ey - 4);
      if (!compact) {
        ctx.font = size - 2 + 'px ' + font;
        const sw = subWidth,
          subX = side > 0 ? left : left + w - sw;
        ctx.strokeStyle = color + '77';
        ctx.strokeRect(subX + 0.5, ey + 2.5, sw, 14);
        ctx.fillStyle = g.busy ? color : '#d2d7df';
        ctx.fillText(sub, x + side * 2, ey + 13);
      }
      ctx.textAlign = 'left';
      return;
    }
    // Keep the full name reachable when neighbouring sectors overlap.
    const near = [];
    for (const d of [18, 43, 68, 93])
      for (const offset of [0, -23, 23, -46, 46, -69, 69]) {
        for (const side of [1, -1])
          near.push([side > 0 ? tx + d : tx - d - w, ty + offset - 10, d * d + offset * offset]);
      }
    for (const [x, y] of near.sort((a, b) => a[2] - b[2])) {
      if (y < headRoom || y + 20 > height - (height > 340 ? 64 : 32)) continue;
      if (x < leftEdge || x + w > rightEdge || collide(x, y, w, 20, regions)) continue;
      const rect = { left: x, top: y, right: x + w, bottom: y + 20, item: g };
      regions.push(rect);
      hud.push(rect);
      const end = x > tx ? x : x + w;
      path(tx, ty, end, y + 10, end, y + 10, color, 0.65, 0.8);
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#080d17';
      ctx.fillRect(x, y, w, 20);
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.fillText(name, x + 2, y + 14);
      return;
    }
  }
  function agent(g, regions, named) {
    let x = g.x,
      y = g.y;
    if (x < -45 || x > width + 45 || y < -45 || y > height + 45) return;
    const hi = hover === g || role === g.id || g.busy;

    const dim =
      !g.busy && !!((role && role !== g.id) || (matching && !g.hits) || (g.count && !g.shown));
    const r =
      (named
        ? min(width < 600 ? 9 : 12, clamp(scale * 0.13, 6, 12))
        : width < 600
          ? 5
          : 9) +
      (hi ? 2 : 0) +
      g.z * 1.35;
    ctx.globalCompositeOperation = 'lighter';
    if (hi) glow(x, y, 34, g.color, dim ? 0.1 : 0.34 + 0.07 * sin(time * 1.6 + g.i));
    glow(x, y, 16, g.color, dim ? 0.08 : 0.23);
    ctx.globalCompositeOperation = 'source-over';
    circle(x, y, r, '#090d14', dim ? 0.48 : 0.98, g.color);
    if (hi) circle(x, y, r + 4 + 0.7 * sin(time * 4), 'transparent', 0.65, g.color);
    if (g.busy) {
      const moving = opt.motion && !reduced.matches;
      const angle = moving ? time * 3.2 + g.i : -Math.PI / 2;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = g.color;
      ctx.shadowBlur = 7;
      ctx.strokeStyle = '#e5fff9';
      ctx.beginPath();
      ctx.arc(x, y, r + 6, angle, angle + Math.PI * 0.78);
      ctx.stroke();
      ctx.restore();
      if (moving) {
        const beat = (time * 0.85 + g.i * 0.37) % 1;
        circle(x, y, r + 8 + beat * 14, 'transparent', 0.9 * (1 - beat), g.color);
      }
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r / 10, r / 10);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = g.color;
    ctx.globalAlpha = dim ? 0.54 : 1;
    ctx.lineWidth = 1.2;
    if (g.icon) ctx.stroke(g.icon);
    else {
      ctx.font = 'bold 10px ' + font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = g.color;
      ctx.fillText(g.mark, 0, 0.5, 15);
    }
    ctx.restore();
    pins.push(g);
    if (named) tag(g, regions, dim && !hi);
  }
  function iconPriority(g, selected, senders, now) {
    if (g.id === selected) return 1000;
    if (g.busy) return 900;
    if (senders.has(g.id)) return 850;
    const coreRole = ['Manager', 'Developer', 'Assistent', 'Assistant'].indexOf(g.id);
    if (coreRole >= 0) return 800 - coreRole;
    const last = Math.max(g.latest || 0, Number(g.work?.[0]?.at || 0));
    const recent = Math.max(0, 1 - Math.max(0, now - last) / 3600000);
    return (
      100 * recent +
      Math.min(30, Math.log2(1 + (g.work?.length || 0)) * 4) +
      Math.min(20, Math.log2(1 + g.count) * 2)
    );
  }
  // Limit text, never the number of territories with an icon.
  function agentLayer(agents, placed, score, capacity, selected, hover, senders, view) {
    const visible = agents.filter(placed);
    const ranks = new Map();
    for (const g of visible) {
      let rank = score(g);
      if (view) {
        if (g.busy || senders.has(g.id)) g.lastLive = view.now;
        const age = view.now - (g.lastLive ?? -Infinity);
        if (age < 30000 && rank < 850) rank = 805 + 20 * (1 - age / 30000);
        const depth = Math.max(-1, Math.min(1, g.z || 0));
        rank += 8 * depth + (g.wasNamed ? 12 : 0);
        if (g === hover) rank += 1100;
      }
      ranks.set(g, rank);
    }
    visible.sort((a, b) => ranks.get(b) - ranks.get(a));
    const named = new Set(
      visible.filter((g) => g.busy || senders.has(g.id) || selected === g.id || g === hover),
    );
    for (const g of visible) {
      if (named.size >= capacity) break;
      if (named.has(g)) continue;
      if (view && (g.x < view.left || g.x > view.right || g.y < (view.top ?? 12) || g.y > (view.bottom ?? view.height - 12))) continue;
      const clearance = g.wasNamed ? 0.83 : 1;
      const overlaps = [...named].some((p) => {
        const width = Math.min(150, 38 + 4 * Math.max(g.id.length, p.id.length));
        return Math.hypot((g.x - p.x) / width, (g.y - p.y) / 45) < clearance;
      });
      if (!overlaps) named.add(g);
    }
    if (view) for (const g of agents) g.wasNamed = named.has(g);
    return { visible, named };
  }
  function renderItems(now) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';

    const regions = [],
      candidates = [],
      show = zoom >= 1.8 || matching || selection || hover?.row;
    hud = [];
    pins = [];
    // Reserve the visible status bars before laying out names and memory tooltips.
    for (const id of ['amResearchLive', 'amChatLive']) {
      const bar = document.getElementById(id);
      if (!bar || bar.hidden || !bar.offsetWidth) continue;
      const box = bar.getBoundingClientRect();
      const bounds = overlay.getBoundingClientRect();
      regions.push({
        left: box.left - bounds.left, right: box.right - bounds.left,
        top: box.top - bounds.top, bottom: box.bottom - bounds.top,
      });
    }
    const senders = new Set(opt.links ? links.flatMap((l) => l.roles || []) : []);
    const space = (rightEdge - leftEdge) * height * clamp(Math.sqrt(zoom), 0.75, 1.35);
    const capacity = clamp(Math.floor(space / 120000) + 3, 3, 16);
    const clock = Date.now();
    const score = (g) => iconPriority(g, role, senders, clock);
    for (const g of agents) {
      const [x, y, z] = agentPosition(g);
      Object.assign(g, { x, y, z, shown: 0, hits: 0, busy: active.has(g.id) });
    }
    // Resolve overlap in the labels. Moving projected icons would put them in other sectors.
    // A worker can contribute before its first memory. Give only those live
    // icons a temporary position, without adding points or moving a sector.
    const guests = agents.filter((g) => !g.placed && (g.busy || senders.has(g.id)));
    const span = max(60, rightEdge - leftEdge - 60);
    const columns = max(1, Math.floor(span / 64) + 1);
    for (const [i, g] of guests.entries()) {
      const n = min(columns, guests.length - Math.floor(i / columns) * columns);
      g.x =
        (leftEdge + rightEdge) / 2 + ((i % columns) - (n - 1) / 2) * min(90, span / max(1, n - 1));
      const row = Math.floor(i / columns);
      g.y = records.length
        ? clamp(height * 0.25 + 46 * row, min(155, height * 0.42), height - 55)
        : height / 2 + (row - Math.floor((guests.length - 1) / columns) / 2) * 55;
      g.z = 0;
    }
    const placed = (g) => current === 'picture' || g.placed || g.busy || senders.has(g.id);
    const { visible, named } = agentLayer(agents, placed, score, capacity, role, hover, senders, {
      now: clock, left: leftEdge, right: rightEdge, height,
      top: headRoom, bottom: height - (height > 340 ? 64 : 32),
    });
    for (const g of visible) {
      const { x, y, busy } = g;
      const gap = busy ? 20 : named.has(g) ? 13 : 8;
      regions.push({ left: x - gap, top: y - gap, right: x + gap, bottom: y + gap });
    }
    ctx.globalCompositeOperation = limit > 650 ? 'source-over' : 'lighter';
    for (const item of records) {
      if (item.i >= limit) break;
      const { row, group, h, pos } = item,
        drift = current !== 'picture' ? 0 : 0.007 * sin((h % 257) + time * 0.46);
      let [x, y, z] = project(pos, item.dx + drift, item.dy + drift * 0.7, item.dz);
      const hit = (!role || group.id === role) && (!matching || matching.has(row.key));
      item.x = x;
      item.y = y;
      item.z = z;
      item.hit = hit;
      group.shown++;
      if (hit) group.hits++;
      if (x < -24 || y < -24 || x > width + 24 || y > height + 24) continue;
      const focus = selection === row.key || item === hover || (growth && item.i === limit - 1);
      const bulk = item.arrival?.batch > 12;
      const age = now - (item.arrival?.start ?? -Infinity);
      // Large imports sweep across the actual cortex once, with no stack of halo rings.
      const pulse =
        bulk && opt.motion && !reduced.matches
          ? max(0, 1 - abs(age - (clamp(core[pos * 3], -1, 1) + 1) * 1450 - 500) / 620)
          : clamp(1 - age / 4000, 0, 1);
      const arrival = growth ? 0 : pulse;
      if (!hit) continue;
      // Pulse the working role's existing colour sector. Only a source that was
      // actually read gets a transfer line. Keep every memory in its own place.
      const energy =
        group.busy && !growth
          ? opt.motion && !reduced.matches
            ? max(0, sin(time * 3.1 - Math.hypot(x - group.x, y - group.y) * 0.045))
            : 0.55
          : 0;
      const a = focus
        ? 1
        : max(
            arrival,
            clamp(0.59 + z * 1.06 + 0.03 * sin(time * 1.35 + (h % 543)) + energy * 0.32, 0.105, 1),
          );
      const radius =
        (opt.pointSize || 1) *
        clamp(
          (limit > 650 ? 2.45 : 3.2) +
            1.4 * z +
            (h % 37) / 55 +
            0.57 * Math.log2(1 + row.used) +
            (row.pinned ? 0.85 : 0),
          0.5,
          4.2,
        ) *
        min(2.2, sqrt(zoom));
      const r =
        (focus ? max(3.2, radius * 1.4) : radius * (1 + energy * 0.25)) *
        clamp(scale / 320, 0.85, 1);
      const color = group.color;
      if (!focus && !arrival && !row.pinned && limit > 650) {
        const half = r * 5.3;
        ctx.globalAlpha = a;
        ctx.drawImage(memoryDot(group), x - half, y - half, 2 * half, 2 * half);
        pins.push(item);
        if (show && z > -0.5) candidates.push(item);
        continue;
      }
      if (hit && (focus || radius > 1.17 || item.i % 3 === 0))
        glow(x, y, r * (focus ? 9 : 5.7), color, a * (focus ? 1 : 0.6));
      if (arrival > 0 && !bulk) {
        const travel = opt.motion && !reduced.matches ? 1 - arrival ** 2 : 0.35;
        circle(x, y, r + 10 + 14 * travel, 'transparent', arrival * 0.84, color);
        circle(x, y, r + 2, 'transparent', arrival * 0.76, '#e1ffff');
      }
      circle(x, y, bulk ? r * (1 + 0.45 * arrival) : r, color, a);
      if (hit) {
        circle(x - r * 0.2, y - r * 0.22, r * 0.32, '#ffffff', focus ? 1 : a * 0.51);
        if (focus || row.pinned) circle(x, y, r + 3, 'transparent', focus ? 0.96 : 0.63, color);
        pins.push(item);
        if (((show || selection || matching) && z > -0.5) || focus) candidates.push(item);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    const main = indexByKey.get(selection) || (hover?.row && hover);
    // Highlight only actual saved sources from this round, including on first visit.
    if (!growth && !main && learned.length) {
      const moving = opt.motion && !reduced.matches;
      const item = learned[moving ? Math.floor(time * 0.5) % learned.length : 0];
      if (item.hit && item.i < limit) {
        const glowSize = moving ? 2 * sin(time * 3) : 0;
        circle(item.x, item.y, 8 + glowSize, 'transparent', 0.88, '#b1ffed');
        if (opt.links && visible.includes(item.group)) {
          arc(
            item.group,
            { x: item.x, y: item.y, color: item.group.color },
            item.group.color,
            0.72,
            moving,
            true,
          );
        }
      }
    }
    if (opt.links) {
      // Connections refer to one actual assignment or a memory included with a later one.
      const peers = new Set();
      const join = (a, b, c, alpha, moving = true) => {
        if (!a || !b || a.i >= limit || b.i >= limit) return;
        if (main && a !== main && b !== main) return;
        if (main) peers.add(a === main ? b : a);
        arc(a, b, c, alpha, moving);
      };
      for (const link of links) {
        if (link.team) {
          const members = link.team
            .map((id) => agents.find((g) => g.id === id))
            .filter((g) => g && placed(g));
          ctx.save();
          ctx.lineCap = 'round';
          ctx.shadowColor = '#000';
          ctx.shadowBlur = 4;
          ctx.setLineDash([4, 5]);
          for (let i = 1; i < members.length; i++)
            arc(members[i - 1], members[i], '#cefff9', 0.98, false);
          ctx.restore();
          continue;
        }
        const b = link.target
          ? agents.find((g) => g.id === link.target && placed(g))
          : indexByKey.get(link.to);
        if (b && link.roles)
          for (const name of link.roles) {
            const a = agents.find((g) => g.id === name);
            if (a && placed(a) && a !== b) arc(a, b, a.color, 0.95, true, true);
          }
        for (const k of link.from) {
          const a = indexByKey.get(k);
          if (link.target) {
            if (a?.i < limit && b && (!main || main === a)) arc(a, b, b.color, 0.8, true, true);
            continue;
          }
          if (!main && (!a?.hit || !b?.hit)) continue;
          join(a, b, a?.group.color || '#fff', main ? 0.65 : 0.155, link.live);
        }
      }
      if (main?.row.turn) {
        const sent = new Set([main.row.source]);
        for (const other of records)
          if (other.row.turn === main.row.turn && !sent.has(other.row.source)) {
            sent.add(other.row.source);
            join(main, other, main.group.color, 0.44, false);
          }
      }
      for (const p of peers) if (!candidates.includes(p)) candidates.push(p);
    }
    for (const g of visible)
      if (senders.has(g.id) && !g.busy) circle(g.x, g.y, 16, 'transparent', 0.82, g.color);
    for (const g of visible) if (!named.has(g) && (!growth || g.shown)) agent(g, regions, false);
    for (const g of named)
      if (!growth || g.shown || g.busy || senders.has(g.id)) agent(g, regions, true);
    if (opt.labels && (show > 0 || matching || main)) {
      const openWidth = rightEdge - leftEdge,
        maxLabels = min(16, Math.round((openWidth * height) / 81000) + 2),
        w = max(88, min(212, openWidth * 0.35));
      let used = 0;
      ctx.font = '11px ' + font;
      candidates.sort(
        (a, b) => (b === main) - (a === main) || b.row.used - a.row.used || b.z - a.z,
      );
      for (const item of candidates) {
        if (used >= (main ? 1 : matching ? min(4, maxLabels) : zoom >= 1.8 ? 2 : 0)) break;
        const text = item.row.text
          .replace(/[#*_>'\r\n]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const l = text.slice(0, Math.floor(w / 6.4)).trim() + (text.length > w / 6.4 ? '…' : '');
        const y = Math.floor(item.y) - 21,
          sz = ctx.measureText(l).width + 11;
        const reverse = item.x + sz + 11 > rightEdge;
        const x = Math.floor(item.x) + (reverse ? -sz - 11 : 11);
        if (
          x < leftEdge ||
          x + sz > rightEdge ||
          y < headRoom ||
          y > height - 82 ||
          collide(x, y, sz, 20, regions)
        )
          continue;
        const rect = { left: x, top: y, right: x + sz, bottom: y + 20, item };
        regions.push(rect);
        hud.push(rect);
        const joinX = reverse ? x + sz : x;
        path(
          item.x,
          item.y,
          joinX,
          y + 10,
          joinX + (reverse ? -6 : 6),
          y + 10,
          item.group.color,
          0.68,
        );
        ctx.globalAlpha = matching || main ? 0.96 : 0.76 + 0.12 * show;
        ctx.fillStyle = '#030506';
        ctx.fillRect(x, y, sz, 20);
        ctx.fillStyle = item.group.color;
        ctx.fillRect(x, y, 2, 20);
        ctx.fillStyle = '#f7f7f8';
        ctx.fillText(l, x + 6, y + 14);
        used++;
      }
    }
  }
  function paint(now) {
    raf = 0;
    if (!visible || document.hidden || modal) return;
    const moving =
      abs(velocity) > 0.0001 ||
      abs(zoom - target) > 0.0005 ||
      abs(panX - toX) + abs(panY - toY) > 0.3 ||
      transition < 1;
    if (!moving && !dirty && (!growth || growth.paused) && !opt.motion) return;
    if (!dirty && now - previous < ((opt.motion && gl && detail > 0.7) || moving ? 14 : 30)) {
      queue();
      return;
    }
    const dt = min(0.055, max(0, (now - previous) / 1000)),
      step = reduced.matches ? 1 : 1 - Math.exp(-11 * dt);
    if (dirty) {
      width = overlay.clientWidth;
      height = overlay.clientHeight;
      if (!width || !height) return;
      ratio = min(2, window.devicePixelRatio || 1);
      for (const c of [overlay, field]) {
        if (c.width !== Math.round(width * ratio)) c.width = Math.round(width * ratio);
        if (c.height !== Math.round(height * ratio)) c.height = Math.round(height * ratio);
      }
      dirty = false;
    }
    if (previous && now - previous < 160) {
      cost += now - previous;
      frames++;
    }
    if (frames >= 60) {
      const budget = cost / frames;
      if (detail > 0.7 && budget > 31) detail = 0.53;
      else if (detail < 0.7 && budget < 37) detail = 1;
      frames = cost = 0;
    }
    previous = now;
    if (opt.motion && !reduced.matches && !growth) {
      time += dt;
      const still = drag || zoom >= 1.38 || selection || focusItem;
      hoverSpeed += ((still ? 0 : hover ? 0.1 : 1) - hoverSpeed) * step;
      if (!still) orbitTime += dt * hoverSpeed * t;
    }
    if (!drag) {
      yaw += velocity * dt;
      velocity *= Math.exp(-5 * dt);
    }
    if (growth) {
      if (!growth.started) growth.started = now;
      if (!growth.paused) growth.fraction = clamp((now - growth.started) / growth.duration, 0, 1);
      const v = growth.fraction;
      limit = min(records.length, 1 + Math.floor(records.length * v));
      progress(records[limit - 1]?.row, limit, v, growth.paused);
      if (v === 1 && !growth?.paused) growth = null;
    }
    transition = opt.motion && !reduced.matches ? min(1, transition + dt * 1.65) : 1;
    if (transition === 1 && t < 1) prepareLayouts();
    t = transition * transition * (3 - 2 * transition);
    zoom += (target - zoom) * step;
    const legend = document.querySelector('#atlasShell .amLegend');
    const pane = document.getElementById('amCard');
    const panelOpen = !pane.hidden && width > 585;
    leftEdge = legend?.offsetWidth ? legend.offsetLeft + legend.offsetWidth + 9 : 9;
    rightEdge = panelOpen ? pane.offsetLeft - 9 : width - 9;
    headRoom = height > 460 ? 67 : 44;
    centerX = (leftEdge + rightEdge) / 2;
    centerY = height / 2;
    const base = min(
      (rightEdge - leftEdge - 7) / (current === 'body' ? 1.54 : current === 'brain' ? 2.78 : 3.1),
      (height - max(55, min(112, height * 0.18))) / 2.13,
    );
    // Constant area per memory until the cloud approaches the viewport.
    const extent = max(18, base),
      natural = sqrt(18 ** 2 + 60 * limit);
    scale =
      zoom *
      (current !== 'picture'
        ? ((current === 'brain' ? 0.81 : 0.9) * natural) / Math.pow(1 + (natural / extent) ** 4, 0.25)
        : extent);
    if (t < 1 && startScale) scale = startScale + (scale - startScale) * t;
    transform();
    if (focusItem) {
      originX = originY = 0;
      const i = focusItem;
      const p = i.row ? project(i.pos, i.dx, i.dy, i.dz) : agentPosition(i);
      toX = -p[0];
      toY = -p[1];
    }
    panX += (toX - panX) * step;
    panY += (toY - panY) * step;
    originX = centerX + panX;
    originY = centerY + panY;
    const hide = current !== 'picture';
    if (field.hidden !== hide) field.hidden = hide;
    if (hide && field.style.display !== 'none') field.style.setProperty('display', 'none', 'important');
    else if (!hide) {
      field.style.display = '';
      dust();
    }
    renderItems(now);
    queue();
  }
  function queue() {
    if (!raf && visible && !document.hidden && !modal) raf = requestAnimationFrame(paint);
  }
  const invalidate = () => {
    dirty = true;
    queue();
  };
  const observe = new ResizeObserver(invalidate);
  observe.observe(overlay);
  document.addEventListener('visibilitychange', invalidate);
  const dialogs = new MutationObserver(() => {
    const open = !!document.querySelector('dialog[open]');
    if (modal === open) return;
    modal = open;
    if (!open) {
      previous = 0;
      invalidate();
    }
  });
  dialogs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  window.addEventListener('resize', invalidate);
  const at = (x, y) => {
    const area = hud.find((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
    if (area) return area.item;
    let best = Infinity,
      found = null;
    for (const p of pins) {
      const dist = (x - p.x) ** 2 + (y - p.y) ** 2;
      if (!p.row && p.memories.length === 1 && found?.row && found.group === p) continue;
      if (dist < (p.row ? (zoom > 1.6 ? 11 : 8) : 15) ** 2 && dist < best) {
        best = dist;
        found = p;
      }
    }
    return found;
  };
  function local(e) {
    const r = overlay.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  function unhover() {
    hover = null;
    tip(null);
    overlay.style.cursor = 'grab';
    invalidate();
  }
  function change(n, x = centerX, y = centerY) {
    const next = clamp(n, 1, 7);
    const factor = next / target;
    if (!focusItem) {
      toX =
        next === 1
          ? 0
          : clamp(
              toX * factor + (x - centerX) * (1 - factor),
              -width * next * 0.49,
              width * next * 0.49,
            );
      toY =
        next === 1
          ? 0
          : clamp(
              toY * factor + (y - centerY) * (1 - factor),
              -height * next * 0.5,
              height * next * 0.5,
            );
    } else if (next === 1) {
      focusItem = null;
      toX = toY = 0;
    }
    target = next;
    zoomChanged(next);
    invalidate();
  }
  function home() {
    focusItem = null;
    toX = toY = 0;
    yaw = current === 'picture' ? 0 : -0.18;
    pitch = velocity = orbitTime = 0;
    change(1);
    unhover();
  }
  const pointers = new Map();
  const span = () => {
    const v = [...pointers.values()];
    return Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]);
  };
  overlay.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const [x, y] = local(e);
    pointers.set(e.pointerId, [x, y]);
    overlay.setPointerCapture(e.pointerId);
    drag = {
      x,
      y,
      sx: x,
      sy: y,
      pan: e.shiftKey || zoom > 1.42,
      moved: pointers.size > 1,
      stamp: e.timeStamp,
    };
    velocity = 0;
    unhover();
    overlay.style.cursor = 'grabbing';
  });
  overlay.addEventListener('pointermove', (e) => {
    const [x, y] = local(e);
    if (!drag) {
      if (e.pointerType === 'touch') return;
      const item = at(x, y);
      if (item !== hover) {
        hover = item;
        tip(item?.row || null, x, y);
        overlay.style.cursor = item ? 'pointer' : 'grab';
        invalidate();
      }
      return;
    }
    if (!pointers.has(e.pointerId)) return;
    const dist = pointers.size === 2 ? span() : 0;
    pointers.set(e.pointerId, [x, y]);
    if (dist) {
      focusItem = null;
      change((target * span()) / dist, x, y);
      return;
    }
    if (!drag.moved && Math.hypot(x - drag.sx, y - drag.sy) < 4) return;
    drag.moved = true;
    const dx = x - drag.x,
      dy = y - drag.y;
    focusItem = null;
    if (drag.pan) {
      panX = toX = clamp(toX + dx, -width * zoom * 0.51, width * zoom * 0.51);
      panY = toY = clamp(toY + dy, -height * zoom * 0.52, height * zoom * 0.52);
    } else {
      yaw += dx * 0.007;
      pitch = clamp(pitch + dy * 0.006, -1.5, 1.5);
      velocity = opt.motion ? clamp((dx * 5) / max(8, e.timeStamp - drag.stamp), -2, 2) : 0;
    }
    drag.x = x;
    drag.y = y;
    drag.stamp = e.timeStamp;
    invalidate();
  });
  function end(e) {
    pointers.delete(e.pointerId);
    if (!drag) return;
    if (pointers.size) {
      const [x, y] = [...pointers.values()][0];
      drag.x = x;
      drag.y = y;
      drag.moved = true;
      return;
    }
    if (e.type === 'pointerup' && !drag.moved) pick(at(...local(e)));
    if (e.timeStamp - drag.stamp > 65) velocity = 0;
    drag = null;
    unhover();
  }
  overlay.onpointerup = overlay.onpointercancel = end;
  overlay.onpointerleave = unhover;
  overlay.ondblclick = (e) => {
    if (!at(...local(e))) change(target > 1.2 ? 1 : 2.55, ...local(e));
  };
  overlay.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      unhover();
      focusItem = null;
      change(
        target * Math.exp(-clamp(e.deltaY * (e.deltaMode === 1 ? 19 : 1), -120, 120) * 0.0025),
        ...local(e),
      );
    },
    { passive: false },
  );
  overlay.onkeydown = (e) => {
    if (
      ['+', '=', '-', 'Home', '0', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(
        e.key,
      )
    )
      e.preventDefault();
    else return;
    if (e.key === 'Home' || e.key === '0') home();
    else if (e.key.startsWith('Arrow')) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        yaw += e.key === 'ArrowLeft' ? -0.13 : 0.13;
      else pitch = clamp(pitch + (e.key === 'ArrowUp' ? -0.13 : 0.13), -1.5, 1.5);
      invalidate();
    } else change(target * (e.key === '-' ? 0.77 : 1.3));
  };
  return {
    update(rows, groups, connections, born) {
      populate(rows, groups, connections, born);
      invalidate();
    },
    filter(id, keys) {
      role = id;
      matching = keys;
      invalidate();
    },
    activity(names) {
      active = new Set(names);
      invalidate();
    },
    learning(start) {
      learned = start
        ? records
            .filter((a) => a.row.type === 'Bron' && a.row.at >= start)
            .sort((a, b) => b.row.at - a.row.at)
            .slice(0, 4)
        : [];
      invalidate();
    },
    configure(values) {
      Object.assign(opt, values);
      if (!opt.motion) velocity = 0;
      invalidate();
    },
    focus(key, near = true) {
      selection = key || '';
      focusItem = indexByKey.get(key) || agents.find((g) => g.id === key) || null;
      if (near && focusItem) change(focusItem.row ? 2.45 : 1.75);
      else invalidate();
    },
    form(name, photo) {
      if (name === current && name !== 'picture') {
        home();
        return;
      }
      // Keep the outgoing pose even when switching mid-transition.
      const nextYaw = name === 'picture' ? 0 : -0.18;
      startScale = scale;
      const start = from === core ? new Float32Array(to.length) : from;
      const c = cos(nextYaw),
        s = sin(nextYaw),
        m = matrix;
      transform();
      const full = name === 'picture' || current === 'picture' || records.length > total;
      const steps = full ? n : records.length;
      for (let j = 0; j < steps; j++) {
        const i = 3 * (full ? j : records[j].pos);
        const x = from[i] * (1 - t) + to[i] * t,
          y = from[i + 1] * (1 - t) + to[i + 1] * t,
          z = from[i + 2] * (1 - t) + to[i + 2] * t;
        const horizontal = m[0] * x + m[3] * y + m[6] * z,
          depth = m[2] * x + m[5] * y + m[8] * z;
        start[i] = c * horizontal - s * depth;
        start[i + 1] = m[1] * x + m[4] * y + m[7] * z;
        start[i + 2] = s * horizontal + c * depth;
      }
      from = start;
      current = name;
      to = name === 'picture' ? forms(name, photo) : fitShape(name);
      transition = t = 0;
      updateGL();
      home();
    },
    grow(on) {
      growth = on
        ? {
            started: 0,
            paused: false,
            fraction: 0,
            duration: clamp(records.length * 45, 4600, 15500),
          }
        : null;
      limit = on ? 0 : records.length;
      home();
    },
    playback(pause, value) {
      if (!growth) return;
      if (Number.isFinite(value)) growth.fraction = clamp(value, 0, 1);
      if (!pause && growth.fraction === 1) growth.fraction = 0;
      growth.paused = pause;
      growth.started = performance.now() - growth.fraction * growth.duration;
      invalidate();
    },
    pause(value) {
      visible = !value;
      if (visible) {
        prepareLayouts();
        invalidate();
      }
    },
    magnify(factor) {
      change(target * factor);
    },
    home,
  };
};
