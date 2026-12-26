/* Aero Paper 物理核心 v0.2
   摺紙幾何 → 質量特性 → 片條氣動力 → 6DOF。SI 單位；紙面座標用 mm。
   機體座標：x 向前、y 向上、z 向右。+z 力矩 = 抬頭。 */
(function (root) {
  const RHO = 1.2, NU = 1.5e-5, G = 9.81, RAD = Math.PI / 180;
  const PRESETS = {
    glider: { name: '捲頭滑翔機', W: 210, L: 297, gsm: 80, roll: 8, rollD: 20, corners: 1, nose: 0, tip: 0, body: 20, winglet: 10, gamma: 12, elev: 8, twist: 0, clip: 0 },
    dart: { name: '經典飛鏢', W: 210, L: 297, gsm: 80, roll: 0, rollD: 15, corners: 2, nose: 0, tip: 0, body: 25, winglet: 10, gamma: 12, elev: 2, twist: 0, clip: 0 },
    snub: { name: '折鼻三角翼', W: 210, L: 297, gsm: 80, roll: 4, rollD: 20, corners: 2, nose: 0, tip: 70, body: 15, winglet: 6, gamma: 10, elev: 6, twist: 0, clip: 0 },
    wide: { name: '寬翼滯空機', W: 297, L: 210, gsm: 80, roll: 9, rollD: 16, corners: 0, nose: 0, tip: 0, body: 14, winglet: 10, gamma: 8, elev: 2, twist: 0, clip: 0 }
  };
  // ---------- 摺紙：每一層是一個凸多邊形，摺一次就沿摺線切開並鏡射 ----------
  function clip(poly, px, py, nx, ny) { // 留下 (p-p0)·n <= 0
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const da = (a[0] - px) * nx + (a[1] - py) * ny, db = (b[0] - px) * nx + (b[1] - py) * ny;
      if (da <= 0) out.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
    }
    return out;
  }
  function area(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
  function foldOnce(layers, px, py, nx, ny) {
    const keep = [], moved = [];
    for (const l of layers) {
      const a = clip(l.p, px, py, nx, ny), b = clip(l.p, px, py, -nx, -ny);
      if (a.length > 2 && area(a) > 0.5) keep.push({ p: a, back: l.back });
      if (b.length > 2 && area(b) > 0.5) moved.push({ p: b.map(q => { const d = (q[0] - px) * nx + (q[1] - py) * ny; return [q[0] - 2 * d * nx, q[1] - 2 * d * ny]; }), back: !l.back });
    }
    return keep.concat(moved.reverse());
  }
  /* 摺線 f：a、b 為摺線上兩點，m 為要翻過去那一側的任一點；
     s 左右對稱、on 只摺第 on 步翻過來的紙（從 0 起算）、k 往背面摺、text 說明 */
  function applyFold(layers, f, no) {
    const one = (L, a, b, m) => {
      let nx = a[1] - b[1], ny = b[0] - a[0]; const n = Math.hypot(nx, ny); if (n < 1) return L; nx /= n; ny /= n;
      if ((m[0] - a[0]) * nx + (m[1] - a[1]) * ny < 0) { nx = -nx; ny = -ny; }
      const keep = [], moved = [];
      for (const l of L) {
        if (f.on >= 0 && l.mv !== f.on) { keep.push(l); continue; }
        const p = clip(l.p, a[0], a[1], nx, ny), q = clip(l.p, a[0], a[1], -nx, -ny);
        if (p.length > 2 && area(p) > 0.5) keep.push({ p, back: l.back, mv: l.mv });
        if (q.length > 2 && area(q) > 0.5) moved.push({ p: q.map(v => { const e = (v[0] - a[0]) * nx + (v[1] - a[1]) * ny; return [v[0] - 2 * e * nx, v[1] - 2 * e * ny]; }), back: !l.back, mv: no });
      }
      moved.reverse(); return f.k ? moved.concat(keep) : keep.concat(moved);
    };
    const flip = p => [-p[0], p[1]];
    let L = one(layers, f.a, f.b, f.m);
    if (f.s && !(Math.abs(f.a[1] - f.b[1]) < 1e-6)) L = one(L, flip(f.a), flip(f.b), flip(f.m)); // 水平線本身就對稱
    return L;
  }
  const sheet = d => [{ p: [[-d.W / 2, 0], [d.W / 2, 0], [d.W / 2, d.L], [-d.W / 2, d.L]], back: false, mv: -1 }];
  const topOf = L => { let t = -1e9; for (const l of L) for (const q of l.p) t = Math.max(t, q[1]); return t; };
  const ext = f => { const dx = f.b[0] - f.a[0], dy = f.b[1] - f.a[1], n = Math.hypot(dx, dy) || 1, k = 600 / n; return [f.a[0] - dx * k, f.a[1] - dy * k, f.b[0] + dx * k, f.b[1] + dy * k]; };
  function foldLines(f) { const e = ext(f); return f.s && Math.abs(f.a[1] - f.b[1]) > 1e-6 ? [e, [-e[0], e[1], -e[2], e[3]]] : [e]; }
  function foldText(f) { const mm = p => `(${Math.round(p[0])}, ${Math.round(p[1])})`; return `沿 ${mm(f.a)} 到 ${mm(f.b)} mm 的線${f.k ? '往背面' : '往正面'}摺${f.s && Math.abs(f.a[1] - f.b[1]) > 1e-6 ? '，左右都摺' : ''}${f.on >= 0 ? `，只摺第 ${f.on + 2} 步翻過來的那片紙` : ''}。`; }
  function foldCustom(d) {
    let L = sheet(d); const steps = [{ text: `準備 ${d.W} × ${d.L} mm 的紙（${d.gsm} g/m²），對摺壓出中線後攤開。`, layers: L, lines: [[0, 0, 0, d.L]] }];
    d.folds.forEach((f, i) => { steps.push({ text: f.text || foldText(f), layers: L, lines: foldLines(f), only: f.on }); L = applyFold(L, f, i); });
    return finish(d, L, topOf(L), steps);
  }
  function foldAll(d) {
    if (d.folds) return foldCustom(d);
    let L = [{ p: [[-d.W / 2, 0], [d.W / 2, 0], [d.W / 2, d.L], [-d.W / 2, d.L]], back: false }];
    let top = d.L; const steps = [];
    const big = 400;
    steps.push({ text: `準備 ${d.W} × ${d.L} mm 的紙（${d.gsm} g/m²），對摺壓出中線後攤開。`, layers: L, lines: [[0, 0, 0, d.L]] });
    if (d.roll > 0) {
      const lines = [[-d.W / 2, top - d.rollD, d.W / 2, top - d.rollD]], before = L;
      for (let i = 0; i < d.roll; i++) { top -= d.rollD; L = foldOnce(L, 0, top, 0, 1); }
      steps.push({ text: `上緣往下摺 ${d.rollD} mm，連續摺 ${d.roll} 次，把重量集中到機頭。`, layers: before, lines });
    }
    let th = 45;
    for (let i = 0; i < d.corners; i++) {
      const c = Math.cos(th * RAD), s = Math.sin(th * RAD), b = d.nose;
      steps.push({ text: i === 0 ? (b > 0 ? `距中線 ${b} mm 處，左右上角沿 45° 線往內摺。` : '左右上角往中線摺，邊緣對齊中線。') : '兩側斜邊再往中線摺一次，摺線壓實。', layers: L, lines: [[b, top, b + big * s, top - big * c], [-b, top, -b - big * s, top - big * c]] });
      L = foldOnce(L, b, top, c, s); L = foldOnce(L, -b, top, -c, s);
      th /= 2;
    }
    if (d.tip > 0) {
      steps.push({ text: `機頭尖端往下摺 ${d.tip} mm。`, layers: L, lines: [[-big, top - d.tip, big, top - d.tip]] });
      top -= d.tip; L = foldOnce(L, 0, top, 0, 1);
    }
    return finish(d, L, top, steps);
  }
  function finish(d, L, top, steps) {
    const S = half(L);
    steps.push({ text: `沿中線向後對摺，再把左右機翼往下摺平。機翼摺線左右各距中線 ${d.body} mm，兩條相距 ${2 * d.body} mm，摺好後機身高 ${d.body} mm。`, layers: L, lines: [[d.body, 0, d.body, top], [-d.body, 0, -d.body, top]] });
    if (d.winglet > 0) steps.push({ text: `左右翼尖各往上摺 ${d.winglet} mm 當小翼。`, layers: L, lines: [[S - d.winglet, 0, S - d.winglet, top], [d.winglet - S, 0, d.winglet - S, top]] });
    steps.push({ text: `機翼上反 ${d.gamma}°，後緣約 15% 弦長往上扳 ${d.elev}°${d.clip > 0 ? `，機頭夾上 ${d.clip} g 配重` : ''}。`, layers: L, lines: [] });
    return { layers: L, top, steps };
  }
  function half(L) { let s = 0; for (const l of L) for (const q of l.p) s = Math.max(s, Math.abs(q[0])); return s; }
  function chordAt(L, u) { // 該展向位置的前後緣與層數
    let lo = 1e9, hi = -1e9, len = 0;
    for (const l of L) {
      let a = 1e9, b = -1e9;
      for (let i = 0; i < l.p.length; i++) {
        const p = l.p[i], q = l.p[(i + 1) % l.p.length];
        if ((p[0] - u) * (q[0] - u) <= 0 && p[0] !== q[0]) { const v = p[1] + (u - p[0]) / (q[0] - p[0]) * (q[1] - p[1]); a = Math.min(a, v); b = Math.max(b, v); }
      }
      if (b > a) { lo = Math.min(lo, a); hi = Math.max(hi, b); len += b - a; }
    }
    return hi > lo ? { lo, hi, n: len / (hi - lo) } : null;
  }
  function stiff(L, u, c) { // ∫ n² dv（m）：層數 n 的紙介於可滑動 n 與完全黏合 n³ 之間，取 n²
    let s = 0; const K = 60, dv = (c.hi - c.lo) / K, seg = [];
    for (const l of L) { const r = chordAt([l], u); if (r) seg.push(r); }
    for (let i = 0; i < K; i++) { const v = c.lo + (i + 0.5) * dv; let n = 0; for (const r of seg) if (v > r.lo && v < r.hi) n++; s += n * n * dv; }
    return s / 1000;
  }
  // ---------- 摺平座標 → 機體座標（m，未扣重心） ----------
  function place(d, S, u, v, gam) {
    const s = u < 0 ? -1 : 1, a = Math.abs(u), h = d.body, tipU = S - d.winglet, cg = Math.cos(gam), sg = Math.sin(gam);
    let y, z;
    if (a <= h) { y = a - h; z = 0; }
    else { const e = Math.max(0, a - tipU), w = Math.min(a, tipU) - h; y = w * sg + e * cg; z = s * (w * cg - e * sg); }
    return [v / 1000, y / 1000, z / 1000];
  }
  function build(d) {
    const F = foldAll(d), S = half(F.layers), gam = d.gamma * RAD, tipU = S - d.winglet, rhoA = d.gsm / 1000;
    if (tipU - d.body < 15) throw new Error('機翼太窄');
    // 質量特性：切成平面片後用三角形邊中點積分（對二次式精確）
    const cuts = [-tipU, -d.body, 0, d.body, tipU], pieces = [];
    for (const l of F.layers) {
      let rest = l.p;
      for (const c of cuts) { const a = clip(rest, c, 0, 1, 0); if (a.length > 2 && area(a) > 0.1) pieces.push({ p: a, back: l.back }); rest = clip(rest, c, 0, -1, 0); if (rest.length < 3) break; }
      if (rest.length > 2 && area(rest) > 0.1) pieces.push({ p: rest, back: l.back });
    }
    const pts = [];
    for (const pc of pieces) for (let i = 1; i + 1 < pc.p.length; i++) {
      const t = [pc.p[0], pc.p[i], pc.p[i + 1]], m = area(t) * 1e-6 * rhoA / 3;
      const mid = u => { const cx = pc.p.reduce((a, q) => a + q[0], 0); return Math.abs(u) < 1e-9 ? (cx < 0 ? -1e-9 : 1e-9) : u; };
      for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; pts.push([m, ...place(d, S, mid((a[0] + b[0]) / 2), (a[1] + b[1]) / 2, gam)]); }
    }
    if (d.clip > 0) pts.push([d.clip / 1000, (F.top - 12) / 1000, -d.body / 2000, 0]);
    let m = 0, cm = [0, 0, 0];
    for (const p of pts) { m += p[0]; for (let k = 0; k < 3; k++) cm[k] += p[0] * p[k + 1]; }
    cm = cm.map(x => x / m); if (Math.abs(cm[2]) < 1e-7) cm[2] = 0;
    let Ix = 0, Iy = 0, Iz = 0, Ixy = 0;
    for (const p of pts) { const x = p[1] - cm[0], y = p[2] - cm[1], z = p[3] - cm[2]; Ix += p[0] * (y * y + z * z); Iy += p[0] * (x * x + z * z); Iz += p[0] * (x * x + y * y); Ixy += p[0] * x * y; }
    // 片條
    const strips = [], N = 7, bw = tipU - d.body;
    let Sw = 0, xac = 0, flex = 0, EIroot = 0;
    const E = 3e9, tp = d.gsm / 1000 / 800;
    const add = (kind, u, du, side) => {
      const c = chordAt(F.layers, side * u); if (!c) return null;
      strips.push({ kind, side, u, lo: c.lo, c: (c.hi - c.lo) / 1000, dy: du / 1000, n: c.n }); return c;
    };
    for (let i = 0; i < N; i++) {
      const u = d.body + (i + 0.5) * bw / N;
      for (const s of [-1, 1]) { const c = add('wing', u, bw / N, s); if (c) { const ch = (c.hi - c.lo) / 1000, dA = ch * bw / N / 1000; Sw += dA; xac += dA * (c.hi / 1000 - 0.25 * ch); if (i === 0) EIroot = E * stiff(F.layers, u, c) * tp ** 3 / 12; } }
    }
    if (Sw < 5e-4 || !EIroot) throw new Error('機翼面積太小');
    xac /= Sw;
    const span = 2 * bw / 1000, AR = span * span / Sw * (1 + 1.9 * d.winglet / (2 * bw)), cbar = Sw / span;
    for (let i = 0; i < 3; i++) add('body', (i + 0.5) * d.body / 3, d.body / 3, 1);
    if (d.winglet > 0) for (let i = 0; i < 2; i++) for (const s of [-1, 1]) add('fin', tipU + (i + 0.5) * d.winglet / 2, d.winglet / 2, s);
    // 1 g 升力下翼根彎曲（懸臂梁、層間可滑動）→ 等效上反增量
    flex = m * G / 2 * (span / 2) ** 2 / (8 * EIroot);
    const slope = 2 * Math.PI * AR / (2 + Math.sqrt(AR * AR + 4)), stall = (14 + 10 * Math.max(0, Math.min(1, (3 - AR) / 2))) * RAD;
    const M = { d, F, S, m, cm, I: [Ix, Iy, Iz, Ixy], strips, Sw, span, AR, cbar, flex, slope, stall, pieces, gam, top: F.top, k: 1 / (Math.PI * 0.75 * AR), cdScale: d.cdScale || 1, elevBias: d.elevBias || 0 };
    setGeom(M, gam); return M;
  }
  function setGeom(M, gam) {
    const cg = Math.cos(gam), sg = Math.sin(gam);
    for (const s of M.strips) {
      const p = place(M.d, M.S, s.side * s.u, 0, gam); s.y = p[1] - M.cm[1]; s.z = p[2] - M.cm[2]; s.x0 = s.lo / 1000 + s.c - M.cm[0];
      if (s.kind === 'wing') { s.ny = cg; s.nz = -s.side * sg; }
      else if (s.kind === 'body') { s.ny = 0; s.nz = 1; }
      else { s.ny = -sg; s.nz = -s.side * cg; }
    }
  }
  // ---------- 氣動力（機體座標） ----------
  function aero(M, v, w, out) {
    let fx = 0, fy = 0, fz = 0, mx = 0, my = 0, mz = 0, L = 0;
    const el = (M.d.elev + M.elevBias) * RAD, tw = M.d.twist * RAD;
    for (const s of M.strips) {
      const xe = s.x0 - 0.75 * s.c;
      const vx = v[0] + w[1] * s.z - w[2] * s.y, vy = v[1] + w[2] * xe - w[0] * s.z, vz = v[2] + w[0] * s.y - w[1] * xe;
      const uN = vy * s.ny + vz * s.nz, V2 = vx * vx + uN * uN; if (V2 < 1e-8) continue;
      const wing = s.kind === 'wing', al = Math.atan2(-uN, vx) + (wing ? s.side * tw / 2 : 0), aa = Math.abs(al);
      const f = 0.5 * (1 - Math.tanh((aa - M.stall) / (6 * RAD))), sa = Math.sin(al);
      const sl = wing ? M.slope : s.kind === 'body' ? 0.5 : 2.5, k = wing ? M.k : 0.35;
      const Re = Math.max(2000, Math.sqrt(V2) * s.c / NU);
      const cd0 = 2 * 1.328 / Math.sqrt(Re) * 1.25 + 0.012 + 0.003 * s.n;
      const cll = sl * Math.sin(al - (wing ? 0.24 * el : 0));
      const cl = f * cll + (1 - f) * 0.95 * Math.sin(2 * al), cd = M.cdScale * (cd0 + f * k * cll * cll) + (1 - f) * 1.9 * sa * sa;
      const q = 0.5 * RHO * V2 * s.c * s.dy, ca = Math.cos(al);
      const A = q * (cl * sa - cd * ca), B = q * (cl * ca + cd * sa); // 沿 x、沿法線
      const x = s.x0 - (0.5 - 0.25 * ca) * s.c, Fy = B * s.ny, Fz = B * s.nz;
      const cmE = wing ? 0.3 * el * f * q * s.c : 0;
      fx += A; fy += Fy; fz += Fz;
      mx += s.y * Fz - s.z * Fy; my += s.z * A - x * Fz - cmE * s.nz; mz += x * Fy - s.y * A + cmE * s.ny;
      if (s.kind === 'body') { // 極低展弦比垂直面：橫流阻力，作用在弦長中點
        const C = q * 1.2 * sa * Math.abs(sa) * s.nz, xm = s.x0 - 0.5 * s.c;
        fz += C; mx += s.y * C; my += -xm * C;
      }
      if (wing) L += B;
    }
    out.f[0] = fx; out.f[1] = fy; out.f[2] = fz; out.t[0] = mx; out.t[1] = my; out.t[2] = mz; out.L = L; return out;
  }
  // ---------- 靜態分析 ----------
  function analyse(M) {
    const o = { f: [0, 0, 0], t: [0, 0, 0] }, V = 5, q = 0.5 * RHO * V * V * M.Sw, polar = [];
    for (let a = -6; a <= 24.01; a += 0.5) {
      const r = a * RAD, c = Math.cos(r), s = Math.sin(r); aero(M, [V * c, -V * s, 0], [0, 0, 0], o);
      polar.push({ a, CL: (o.f[1] * c + o.f[0] * s) / q, CD: (o.f[1] * s - o.f[0] * c) / q, Cm: o.t[2] / q / M.cbar });
    }
    let trim = null;
    for (let i = 1; i < polar.length; i++) { const p = polar[i - 1], n = polar[i]; if (p.Cm > 0 && n.Cm <= 0) { const t = p.Cm / (p.Cm - n.Cm), g = k => p[k] + t * (n[k] - p[k]); trim = { a: g('a'), CL: g('CL'), CD: g('CD') }; break; } }
    if (trim && trim.CL <= 0.02) trim = null;
    const p1 = polar.find(p => p.a === 0), p2 = polar.find(p => p.a === 6), sm = -(p2.Cm - p1.Cm) / (p2.CL - p1.CL);
    if (trim) { trim.LD = trim.CL / trim.CD; trim.V = Math.sqrt(2 * M.m * G / (RHO * M.Sw * Math.hypot(trim.CL, trim.CD))); trim.sink = trim.V / Math.hypot(1, trim.LD); }
    return { polar, trim, sm, xcg: M.cm[0], flexMm: M.flex * M.span / 2 * 1000 };
  }
  // ---------- 6DOF ----------
  function rot(q, v) { const [w, x, y, z] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; }
  const inv = q => [q[0], -q[1], -q[2], -q[3]];
  /* launch: {v 速度, el 仰角°, bank 滾轉°, h 出手高度, wind 側風 m/s, tmax} → 100 Hz 軌跡 */
  function fly(M, L) {
    const el = L.el * RAD, a0 = 2 * RAD, dt = 1 / 1000, th = (el + a0) / 2, bk = (L.bank || 0) * RAD / 2;
    // 先繞 z 抬頭，再繞機體 x 滾轉
    let q = [Math.cos(th) * Math.cos(bk), Math.cos(th) * Math.sin(bk), Math.sin(th) * Math.sin(bk), Math.sin(th) * Math.cos(bk)];
    let p = [0, L.h, 0], v = [L.v * Math.cos(el), L.v * Math.sin(el), 0], w = L.w ? L.w.slice() : [0, 0, 0], flex = 0, nmax = 0;
    const o = { f: [0, 0, 0], t: [0, 0, 0] }, tr = [], [Ix, Iy, Iz, Ixy] = M.I, det = Ix * Iy - Ixy * Ixy, W = M.m * G, tmax = L.tmax || 25;
    let t = 0, i = 0;
    for (; t < tmax; i++) {
      if (i % 10 === 0) { setGeom(M, M.gam + flex); tr.push([t, ...p, ...q, Math.hypot(...v)]); }
      const iq = inv(q), va = rot(iq, [v[0], v[1], v[2] - (L.wind || 0)]);
      aero(M, va, w, o);
      const n = o.L / W; nmax = Math.max(nmax, Math.abs(n));
      flex += (Math.max(-0.5, Math.min(0.6, 0.6 * Math.tanh(n * M.flex / 0.6))) - flex) * dt / 0.02;
      const f = rot(q, o.f);
      v[0] += f[0] / M.m * dt; v[1] += (f[1] / M.m - G) * dt; v[2] += f[2] / M.m * dt;
      const hx = Ix * w[0] - Ixy * w[1], hy = Iy * w[1] - Ixy * w[0], hz = Iz * w[2];
      const tx = o.t[0] - (w[1] * hz - w[2] * hy), ty = o.t[1] - (w[2] * hx - w[0] * hz), tz = o.t[2] - (w[0] * hy - w[1] * hx);
      w[0] += (Iy * tx + Ixy * ty) / det * dt; w[1] += (Ixy * tx + Ix * ty) / det * dt; w[2] += tz / Iz * dt;
      p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
      const [a, b, c, d] = q, h = dt / 2;
      q = [a - h * (b * w[0] + c * w[1] + d * w[2]), b + h * (a * w[0] + c * w[2] - d * w[1]), c + h * (a * w[1] + d * w[0] - b * w[2]), d + h * (a * w[2] + b * w[1] - c * w[0])];
      const nn = Math.hypot(...q); q = q.map(x => x / nn); t += dt;
      if (p[1] <= 0.01) break;
    }
    tr.push([t, ...p, ...q, Math.hypot(...v)]); setGeom(M, M.gam);
    const apex = Math.max(...tr.map(r => r[2]));
    return { tr, t, dist: p[0], side: p[2], apex, nmax };
  }
  // ---------- 最佳化：只動不必重摺的項目；靜穩定度低於 3% 會扣分 ----------
  function optimise(d, L, goal, set) {
    let best = { ...d }; const val = x => { try { const m = build(x), r = fly(m, { ...L, tmax: 15 }); return -300 * Math.max(0, 0.03 - analyse(m).sm) + (goal === 'time' ? r.t : r.dist) - 0.5 * Math.abs(r.side); } catch (e) { return -1e9; } };
    let s = val(best); const rng = { elev: [0, 20, 4], clip: [0, 2, 0.4] };
    let step = 1;
    for (let it = 0; it < 6; it++) {
      let hit = false;
      for (const k of set || Object.keys(rng)) for (const sg of [1, -1]) {
        const x = { ...best }; x[k] = Math.round(Math.max(rng[k][0], Math.min(rng[k][1], x[k] + sg * rng[k][2] * step)) * 10) / 10;
        if (x[k] === best[k]) continue; const y = val(x); if (y > s + 1e-3) { s = y; best = x; hit = true; break; }
      }
      if (!hit) step /= 2;
    }
    return best;
  }
  // ---------- 由實拍側視軌跡 [t,x,y] 反推出手條件與修正係數 ----------
  function fitTrack(d, pts, h) {
    const n = pts.length, run = x => { const M = build(d); M.cdScale = x[2]; M.elevBias = x[3]; return fly(M, { v: x[0], el: x[1], h, tmax: pts[n - 1][0] + 0.05 }); };
    const cost = x => {
      if (x[0] < 1 || x[0] > 20 || x[1] < -40 || x[1] > 70 || x[2] < 0.4 || x[2] > 4 || Math.abs(x[3]) > 12) return 1e6;
      const tr = run(x).tr; let e = 0;
      for (const p of pts) { const i = Math.min(tr.length - 1, Math.round(p[0] * 100)); e += (tr[i][1] - p[1]) ** 2 + (tr[i][2] - p[2]) ** 2; }
      return e / n + 0.002 * ((x[2] - 1) ** 2 + (x[3] / 5) ** 2);
    };
    const k = Math.min(n - 1, Math.max(1, pts.findIndex(p => p[0] > 0.12))), dx = pts[k][1] - pts[0][1], dy = pts[k][2] - pts[0][2] + 0.5 * G * pts[k][0] ** 2 * 0.5;
    const s0 = [Math.max(2, Math.min(15, Math.hypot(dx, dy) / pts[k][0])), Math.max(-30, Math.min(60, Math.atan2(dy, dx) / RAD)), 1, 0], st = [1, 6, 0.4, 2];
    let X = [s0]; for (let i = 0; i < 4; i++) { const y = s0.slice(); y[i] += st[i]; X.push(y); }
    X = X.map(x => ({ x, c: cost(x) }));
    for (let it = 0; it < 110; it++) { // Nelder–Mead
      X.sort((a, b) => a.c - b.c); const w = X[4], c = [0, 1, 2, 3].map(i => (X[0].x[i] + X[1].x[i] + X[2].x[i] + X[3].x[i]) / 4);
      const at = r => { const x = c.map((v, i) => v + r * (w.x[i] - v)); return { x, c: cost(x) }; };
      let r = at(-1);
      if (r.c < X[0].c) { const e = at(-2); X[4] = e.c < r.c ? e : r; }
      else if (r.c < X[3].c) X[4] = r;
      else { r = at(0.5); if (r.c < w.c) X[4] = r; else for (let j = 1; j < 5; j++) { const x = X[j].x.map((v, i) => (v + X[0].x[i]) / 2); X[j] = { x, c: cost(x) }; } }
    }
    X.sort((a, b) => a.c - b.c); const x = X[0].x, res = run(x); let e = 0;
    for (const p of pts) { const i = Math.min(res.tr.length - 1, Math.round(p[0] * 100)); e += (res.tr[i][1] - p[1]) ** 2 + (res.tr[i][2] - p[2]) ** 2; }
    return { v: x[0], el: x[1], cdScale: x[2], elevBias: x[3], rms: Math.sqrt(e / n), res };
  }
  root.Aero = { PRESETS, clip, applyFold, sheet, topOf, foldLines, foldText, foldAll, build, analyse, fly, optimise, fitTrack, place, rot, area, half, G };
  if (typeof module !== 'undefined') module.exports = root.Aero;
})(typeof window !== 'undefined' ? window : globalThis);
