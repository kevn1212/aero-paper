const A = require('../src/aero.js'), assert = require('assert');
for (const [k, d] of Object.entries(A.PRESETS)) {
  const F = A.foldAll(d), a = F.layers.reduce((s, l) => s + A.area(l.p), 0);
  assert(Math.abs(a - d.W * d.L) < 5, 'area ' + a);
  const M = A.build(d); assert(Math.abs(M.m - d.W * d.L * 1e-9 * d.gsm - d.clip / 1000) < 2e-6);
  for (const e of [0, 2, 3, 4, 6, 8]) {
    const m = A.build({ ...d, elev: e }), z = A.analyse(m), r = A.fly(m, { v: 7, el: 10, h: 1.5 });
    if (e === 0) console.log(k, 'm', (m.m * 1e3).toFixed(2), 'S', (m.Sw * 1e4).toFixed(0), 'b', (m.span * 100).toFixed(1), 'AR', m.AR.toFixed(2), 'cg/L', (m.cm[0] * 1000 / m.top).toFixed(3), 'SM', z.sm.toFixed(3), 'flex mm', z.flexMm.toFixed(1), 'I', m.I.map(x => x.toExponential(1)).join(' '));
    console.log('  e', e, z.trim && Object.values(z.trim).map(x => x.toFixed(2)).join(' '), '| t', r.t.toFixed(2), 'x', r.dist.toFixed(1), 'z', r.side.toFixed(2), 'apex', r.apex.toFixed(2), 'n', r.nmax.toFixed(1));
  }
}
// 真空自由落體：阻力歸零時應等於拋物線
{ const M = A.build(A.PRESETS.dart); M.strips = []; const r = A.fly(M, { v: 5, el: 20, h: 1.5 }); const vy = 5 * Math.sin(20 * Math.PI / 180), t = (vy + Math.sqrt(vy * vy + 2 * 9.81 * 1.49)) / 9.81; assert(Math.abs(r.t - t) < 3e-3); assert(Math.abs(r.dist - 5 * Math.cos(20 * Math.PI / 180) * t) < 0.02); }
// 左右對稱時不應偏航；扭轉應使航向偏
{ const r = A.fly(A.build(A.PRESETS.glider), { v: 6, el: 5, h: 1.5 }); assert(Math.abs(r.side) < 1e-6, 'side ' + r.side); const s = t => A.fly(A.build({ ...A.PRESETS.glider, twist: t }), { v: 6, el: 5, h: 1.5 }).side; console.log('twist ±1.5', s(1.5), s(-1.5)); assert(Math.abs(s(1.5) + s(-1.5)) < 1e-6); }
// 平滑滑翔時：長時間飛行收斂到配平值
{ const M = A.build(A.PRESETS.glider), z = A.analyse(M), r = A.fly(M, { v: z.trim.V, el: -10, h: 40, tmax: 12 }), a = r.tr[r.tr.length - 300], b = r.tr[r.tr.length - 2]; console.log('LD static', z.trim.LD, 'dyn', (b[1] - a[1]) / (a[2] - b[2]), 'V', z.trim.V, b[8]); }
// 反推：合成軌跡
{ const d = A.PRESETS.snub, M = A.build(d); M.cdScale = 1.4; M.elevBias = 1; const r = A.fly(M, { v: 6.5, el: 8, h: 1.5 }); const pts = r.tr.filter((_, i) => i % 7 === 0).map(p => [p[0], p[1] + (Math.sin(p[0] * 91) * 0.03), p[2] + Math.cos(p[0] * 77) * 0.03]); const T = Date.now(), f = A.fitTrack(d, pts, 1.5); console.log('fit', f.v, f.el, f.cdScale, f.elevBias, f.rms, Date.now() - T, 'ms'); }
for (const c of [0.5, 1, 1.5, 2]) { const M = A.build({ ...A.PRESETS.wide, clip: c }), z = A.analyse(M), r = A.fly(M, { v: 6, el: 5, h: 1.5 }); console.log('wide clip', c, z.sm.toFixed(3), r.dist.toFixed(1), r.t.toFixed(2)); }
{ const T = Date.now(); for (const [k, d] of Object.entries(A.PRESETS)) for (const g of ['dist', 'time']) { const o = A.optimise(d, { v: 7, el: 10, h: 1.5 }, g), r = A.fly(A.build(o), { v: 7, el: 10, h: 1.5 }); console.log('opt', k, g, o.elev, o.clip, o.gamma, r.dist.toFixed(1), r.t.toFixed(2)); } console.log(Date.now() - T, 'ms'); }
// 各國摺法：面積守恆、摺完能配平、小擾動下不翻轉
for (const n of require('../src/nations.js')) { const F = A.foldAll(n.d), S = F.layers.reduce((s, l) => s + A.area(l.p), 0); assert(Math.abs(S - n.d.W * n.d.L) < 5, n.id); const M = A.build(n.d), z = A.analyse(M); assert(z.sm > 0.02 && z.trim, n.id + ' 靜穩定'); const r = A.fly(M, { v: 7, el: 8, bank: 4, h: 1.5 }); assert(r.dist > 6, n.id + ' ' + r.dist); }
// 參數機型改寫成摺線清單後，質量特性應相同
{ const d = A.PRESETS.glider, H = v => ({ a: [-100, v], b: [100, v], m: [0, v + 1], s: 1 }), folds = []; let T = 297; for (let i = 0; i < d.roll; i++) folds.push(H(T -= d.rollD)); folds.push({ a: [0, T], b: [70, T - 70], m: [100, T], s: 1 }); const a = A.build(d), b = A.build({ ...d, folds }); for (let i = 0; i < 4; i++) assert(Math.abs(a.I[i] - b.I[i]) < 1e-9); assert(Math.abs(a.cm[0] - b.cm[0]) < 1e-7); }
console.log('ALL TESTS PASSED');
