{
const $ = i => document.getElementById(i), RAD = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), f1 = x => x.toFixed(1), f2 = x => x.toFixed(2);
const css = n => getComputedStyle(document.body).getPropertyValue(n);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('aeropaper.' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('aeropaper.' + k, JSON.stringify(v)); } catch (e) { } } };
const FOLD = [['roll', '捲頭次數', 0, 9, 1, '次'], ['rollD', '每次捲摺', 10, 25, 1, 'mm'], ['corners', '摺角次數', 0, 2, 1, '次'], ['nose', '鈍頭半寬', 0, 40, 5, 'mm'], ['tip', '鼻尖下摺', 0, 80, 5, 'mm']];
const WING = [['body', '機身高度', 8, 40, 1, 'mm'], ['winglet', '翼尖小翼', 0, 25, 1, 'mm'], ['gamma', '上反角', 0, 30, 1, '°'], ['elev', '後緣上扳', 0, 20, 0.5, '°'], ['twist', '左右扭轉差', -4, 4, 0.5, '°'], ['clip', '機頭配重', 0, 2, 0.1, 'g']];
const FLY = [['v', '出手速度', 2, 14, 0.1, 'm/s'], ['el', '發射仰角', -20, 60, 1, '°'], ['bank', '出手滾轉', -45, 45, 1, '°'], ['h', '出手高度', 0.5, 3, 0.1, 'm'], ['wind', '側風', -2, 2, 0.1, 'm/s']];
const okNum = (o, defs) => defs.every(d => Number.isFinite(o[d[0]]) && o[d[0]] >= d[2] - 1e-9 && o[d[0]] <= d[3] + 1e-9);
const okPt = p => Array.isArray(p) && p.length === 2 && p.every(x => Number.isFinite(x) && Math.abs(x) <= 800);
const okFolds = F => Array.isArray(F) && F.length <= 20 && F.every((f, i) => f && okPt(f.a) && okPt(f.b) && okPt(f.m) && Math.hypot(f.a[0] - f.b[0], f.a[1] - f.b[1]) >= 1 && (f.on === undefined || (Number.isInteger(f.on) && f.on >= 0 && f.on < i)));
const okDesign = d => !!d && typeof d === 'object' && okNum(d, WING) && (d.folds ? okFolds(d.folds) && d.W >= 100 && d.W <= 420 && d.L >= 100 && d.L <= 420 : okNum(d, FOLD) && ((d.W === 210 && d.L === 297) || (d.W === 297 && d.L === 210))) && d.gsm >= 50 && d.gsm <= 150 && (d.cdScale === undefined || (d.cdScale >= 0.3 && d.cdScale <= 5)) && (d.elevBias === undefined || Math.abs(d.elevBias) <= 15);
// 外來設計只取已知欄位；說明文字不採用，改由程式產生
const cleanFold = f => ({ a: f.a.map(Number), b: f.b.map(Number), m: f.m.map(Number), ...(f.s ? { s: 1 } : {}), ...(f.k ? { k: 1 } : {}), ...(f.on >= 0 ? { on: f.on } : {}) });
const cleanD = d => { const o = {}; for (const k of ['W', 'L', 'gsm', 'cdScale', 'elevBias', ...WING.map(x => x[0]), ...(d.folds ? [] : FOLD.map(x => x[0]))]) if (d[k] !== undefined) o[k] = +d[k]; if (d.folds) o.folds = d.folds.map(cleanFold); return o; };
let D = store.get('design2', null); if (!okDesign(D)) D = { ...Aero.PRESETS.glider };
let L = store.get('launch', null); if (!L || !okNum(L, FLY)) L = { v: 7, el: 8, bank: 0, h: 1.5, wind: 0 };
let AR = { dist: 5, along: 3 }, best = store.get('best', {}), undo = [], M, Z, R = null, step = 0, tab = 'fold';

// ---------- 分頁 ----------
const TABS = [['fold', '摺紙'], ['ana', '分析'], ['fly', '試飛'], ['cmp', '比對'], ['ar', 'AR 連線']];
$('tabs').innerHTML = TABS.map(t => `<button role="tab" id="t-${t[0]}" aria-controls="p-${t[0]}">${t[1]}</button>`).join('');
function show(t) { tab = t; for (const [k] of TABS) { $('p-' + k).hidden = k !== t; $('t-' + k).setAttribute('aria-selected', k === t); } $('main').scrollTop = 0; $('app').classList.toggle('wiz', mode === 'custom' && t === 'fold' && !arOn); if (t === 'ana') drawAna(); if (t === 'cmp') drawCmp(); if (t === 'fold' && (!flying || flying.done)) setCam('look'); }
TABS.forEach(([k]) => $('t-' + k).onclick = () => show(k));

// ---------- 滑桿 ----------
function sliders(host, defs, obj, change) {
  $(host).innerHTML = defs.map(d => `<div class="ctl"><label for="i-${d[0]}">${d[1]}</label><input type="range" id="i-${d[0]}" min="${d[2]}" max="${d[3]}" step="${d[4]}"><output id="o-${d[0]}"></output></div>`).join('');
  defs.forEach(d => { const e = $('i-' + d[0]); let before; e.onpointerdown = e.onkeydown = () => { before = { ...obj() }; }; e.oninput = () => change({ [d[0]]: +e.value }); e.onchange = () => { if (before && host !== 'ctl-fly' && host !== 'ctl-ar') { undo.push(before); before = null; $('undo').disabled = false; } }; });
}
const syncS = (defs, o) => defs.forEach(d => { $('i-' + d[0]).value = o[d[0]]; $('o-' + d[0]).textContent = (Number.isInteger(d[4]) ? o[d[0]] : f1(o[d[0]])) + ' ' + d[5]; });
sliders('ctl-fold', FOLD, () => D, p => setDesign({ ...D, ...p }));
sliders('ctl-wing', WING, () => D, p => { setDesign({ ...D, ...p }); if (mode === 'custom') { drawEd(); store.set('draft', cleanD(D)); } });
const syncD = () => { $('ctl-fold').hidden = !!D.folds; if (!D.folds) syncS(FOLD, D); syncS(WING, D); $('gsm').value = D.gsm; $('uncal').hidden = !D.cdScale; };
sliders('ctl-fly', FLY, () => L, p => { Object.assign(L, p); syncS(FLY, L); store.set('launch', L); });
const ARC = [['dist', '離路徑距離', 2, 12, 0.5, 'm'], ['along', '離出手點', 0, 12, 0.5, 'm']];
sliders('ctl-ar', ARC, () => AR, p => { Object.assign(AR, p); syncS(ARC, AR); });
$('presets').innerHTML = Object.entries(Aero.PRESETS).map(([k, p]) => `<button data-k="${k}">${p.name}</button>`).join('');
$('presets').onclick = e => { const k = e.target.dataset.k; if (k) { push(); step = 0; setDesign({ ...Aero.PRESETS[k] }); setMode('preset'); } };
const push = () => { undo.push({ ...D }); $('undo').disabled = false; };
$('undo').disabled = true; $('undo').onclick = () => { const d = undo.pop(); if (d) { setDesign(d); setMode(modeOf(d), 'check'); } $('undo').disabled = !undo.length; };
$('orient').onclick = () => { push(); setDesign({ ...D, W: D.L, L: D.W, ...(D.folds ? { folds: [] } : {}) }); if (D.folds) openEditor('paper'); };
$('gsm').onchange = e => { push(); setDesign({ ...D, gsm: +e.target.value }); };
function setDesign(d) {
  try {
    if (!d.folds && d.L - d.roll * d.rollD - d.tip < 70) throw new Error('紙不夠長，請減少捲頭或鼻尖下摺');
    const m = Aero.build(d); M = m; D = d; $('folderr').textContent = '';
  } catch (e) { $('folderr').textContent = '這樣摺不出飛機：' + e.message + '。保留上一個設計。'; syncD(); return false; }
  Z = Aero.analyse(M); store.set('design2', D); syncD(); marks();
  drawStep(); stopFlight(); makePlane(); if (tab === 'fold') setCam('look'); if (tab === 'ana') drawAna();
  hud(`${f1(M.m * 1000)} g　翼展 ${f1(M.span * 100)} cm　` + (Z.trim ? `滑翔比 ${f1(Z.trim.LD)}` : Z.sm < 0.01 ? '重心太後，會翻' : '無法配平，會俯衝'));
  return true;
}
const hud = t => { $('hud').textContent = t; };

// ---------- 摺紙步驟圖（同一個幾何引擎畫出） ----------
const polys = (L, H, only) => L.map(l => `<polygon points="${l.p.map(q => q[0].toFixed(1) + ',' + (H - q[1]).toFixed(1)).join(' ')}" style="fill:${l.back ? '#a9d5f0' : '#ffffff'};stroke:${only >= 0 && l.mv === only ? '#d63a24' : '#10324b'};stroke-width:1.2;stroke-linejoin:round"/>`).join('');
function drawStep() {
  const S = M.F.steps; step = clamp(step, 0, S.length - 1); const s = S[step];
  $('stepno').textContent = `步驟 ${step + 1} / ${S.length}`; $('steptx').textContent = s.text; $('s-prev').disabled = !step; $('s-next').disabled = step === S.length - 1;
  const W = D.W, H = D.L, y = v => H - v;
  const box = s.layers.reduce((b, l) => { l.p.forEach(q => { b[0] = Math.max(b[0], Math.abs(q[0])); b[1] = Math.max(b[1], q[1]); }); return b; }, [0, 0]);
  $('stepsvg').setAttribute('viewBox', `${-W / 2 - 8} -8 ${W + 16} ${H + 16}`);
  $('stepsvg').innerHTML = `<defs><clipPath id="cp"><rect x="${-box[0]}" y="${y(box[1])}" width="${2 * box[0]}" height="${box[1]}"/></clipPath></defs>` +
    polys(s.layers, H, s.only) +
    s.lines.map(l => `<line x1="${l[0]}" y1="${y(l[1])}" x2="${l[2]}" y2="${y(l[3])}" clip-path="url(#cp)" style="stroke:#d63a24;stroke-width:3;stroke-dasharray:9 6"/>`).join('');
}
$('s-prev').onclick = () => { step--; drawStep(); }; $('s-next').onclick = () => { step++; drawStep(); };

// ---------- 分析 ----------
function svgSize(id) { const e = $(id); return [e, e.clientWidth || 340, e.clientHeight || 230]; }
function drawAna() {
  const t = Z.trim, tips = [], over = t ? L.v / t.V : 0, flexP = Z.flexMm / (M.span / 2 * 1000);
  let v;
  if (Z.sm < 0.01) { v = '重心太靠後，會抬頭翻滾'; tips.push('機頭多捲一次，或夾一個迴紋針（約 0.5 到 1 g），讓重心往前移。'); }
  else if (!t) { v = '機頭太重或後緣太平，會一路俯衝'; tips.push('把後緣往上扳 2° 到 4°，或減少機頭配重。'); }
  else { v = t.LD > 4 ? '穩定，滑翔效率不錯' : '穩定，但阻力偏大'; }
  if (Z.sm >= 0.01 && Z.sm < 0.05) tips.push('靜穩定度偏低，紙摺歪一點就會影響飛行。機頭加 0.5 g 會更穩。');
  if (Z.sm > 0.2) tips.push('靜穩定度偏高，飛機很穩但難拉起，可以少捲一次機頭。');
  if (t && over > 1.4) tips.push(`目前出手 ${f1(L.v)} m/s，是滑翔速度 ${f1(t.V)} m/s 的 ${f1(over)} 倍，會先衝高再失速。想平飛就丟輕一點，想丟大力就把後緣扳平一些。`);
  if (flexP > 0.12) tips.push(`翼尖在平飛時就會上彎約 ${f1(Z.flexMm)} mm。把前緣多捲一層或換較重的紙，翼根會更硬。`);
  if (D.winglet < 6 && D.gamma < 10) tips.push('沒有小翼、上反角也小，容易偏航轉圈。翼尖上摺 10 mm 會改善航向穩定。');
  if (Math.abs(D.twist) > 0.4) tips.push('左右機翼扭轉不同，飛行會往一側偏。把兩邊後緣調到一樣高。');
  if (!tips.length) tips.push('結構與配平都在合理範圍，可以去試飛。');
  $('verdict').textContent = v; $('advice').innerHTML = tips.map(x => `<li>${x}</li>`).join('');
  $('nums').innerHTML = [['總重', f1(M.m * 1000) + ' g'], ['機翼面積', (M.Sw * 1e4).toFixed(0) + ' cm²'], ['展弦比', f1(M.AR)], ['靜穩定度', (Z.sm * 100).toFixed(0) + '% 弦長'], ['滑翔比', t ? f1(t.LD) : '無'], ['滑翔速度', t ? f1(t.V) + ' m/s' : '無'], ['下沉率', t ? f2(t.sink) + ' m/s' : '無'], ['平飛翼尖上彎', f1(Z.flexMm) + ' mm']].map(n => `<div><b>${n[1]}</b><span>${n[0]}</span></div>`).join('');
  { // 俯視
    const [e, W, H] = svgSize('top-svg'), k = Math.min((W - 170) / M.top, (H - 20) / (2 * M.S)), X = v => 12 + v * k, Y = u => H / 2 + u * k, np = M.cm[0] * 1000 - Z.sm * M.cbar * 1000, cg = M.cm[0] * 1000;
    const mark = (x, c, t, yy) => `<line x1="${X(x)}" x2="${X(x)}" y1="${H / 2}" y2="${yy}" style="stroke:${c};stroke-width:2"/><circle cx="${X(x)}" cy="${H / 2}" r="6" style="fill:${c}"/><line x1="${X(x)}" x2="${X(M.top) + 12}" y1="${yy}" y2="${yy}" style="stroke:${c};stroke-width:2"/><text x="${X(M.top) + 17}" y="${yy + 5}" style="font-weight:700">${t}</text>`;
    e.innerHTML = M.F.layers.map(l => `<polygon points="${l.p.map(q => X(q[1]).toFixed(1) + ',' + Y(q[0]).toFixed(1)).join(' ')}" style="fill:${l.back ? '#a9d5f0' : '#fff'};stroke:#10324b;stroke-width:.8"/>`).join('') + mark(cg, '#d63a24', `重心 ${cg.toFixed(0)} mm`, 22) + mark(np, '#1b6fa8', `氣動中心 ${np.toFixed(0)} mm`, H - 22);
  }
  { // 極曲線
    const [e, W, H] = svgSize('polar'), P = Z.polar, x = a => 34 + (a + 6) / 30 * (W - 90), lo = Math.min(-0.2, ...P.map(p => Math.min(p.CL, p.Cm))), hi = Math.max(0.8, ...P.map(p => p.CL)), y = c => 12 + (hi - c) / (hi - lo) * (H - 44);
    const ln = (k, c, n) => { const q = P[P.length - 1]; return `<polyline points="${P.map(p => x(p.a).toFixed(1) + ',' + y(p[k]).toFixed(1)).join(' ')}" style="fill:none;stroke:${c};stroke-width:2.5"/><text x="${x(24) + 5}" y="${y(q[k]) + 5}" style="font-weight:700;fill:${c}">${n}</text>`; };
    e.innerHTML = `<line x1="34" x2="${x(24)}" y1="${y(0)}" y2="${y(0)}" style="stroke:var(--mute)"/><text x="6" y="${y(0) + 5}">0</text><text x="6" y="${y(0.5) + 5}">0.5</text><line x1="34" x2="${x(24)}" y1="${y(0.5)}" y2="${y(0.5)}" style="stroke:var(--line)"/>` + [0, 6, 12, 18, 24].map(a => `<text x="${x(a)}" y="${H - 6}" text-anchor="middle">${a}°</text>`).join('') + (t ? `<line x1="${x(t.a)}" x2="${x(t.a)}" y1="12" y2="${H - 24}" style="stroke:var(--ink);stroke-dasharray:4 4"/><text x="${x(t.a) + 5}" y="22">配平 ${f1(t.a)}°</text>` : '') + ln('CL', 'light-dark(#1b6fa8,#7cc0ea)', '升力') + ln('CD', 'var(--red)', '阻力') + ln('Cm', 'var(--mute)', '力矩');
  }
}

// ---------- 3D ----------
let ren, scene, cam, plane, trail, ghost, shadow, world, camMode = 'look', orbit = { a: 0.75, e: 0.5, r: 0.42 }, flying = null, arOn = false, dirty = true;
const has3 = typeof THREE !== 'undefined';
function sprite(txt) { const c = document.createElement('canvas'); c.width = 160; c.height = 64; const g = c.getContext('2d'); g.font = '700 44px sans-serif'; g.fillStyle = '#10324b'; g.textAlign = 'center'; g.fillText(txt, 80, 48); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) })); s.scale.set(0.9, 0.36, 1); return s; }
function init3() {
  try { ren = new THREE.WebGLRenderer({ canvas: $('gl'), alpha: true, antialias: true }); } catch (e) { hud('這個裝置無法顯示 3D，其他功能仍可使用'); return; }
  ren.setPixelRatio(Math.min(2, devicePixelRatio || 1)); scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(50, 1, 0.02, 200);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9cc7df, 0.75)); const s = new THREE.DirectionalLight(0xffffff, 0.55); s.position.set(-3, 8, 5); scene.add(s);
  world = new THREE.Group(); scene.add(world);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.MeshBasicMaterial({ color: 0xe9c98f })); fl.rotation.x = -Math.PI / 2; fl.position.set(20, -0.01, 0); world.add(fl);
  const seg = []; for (let x = 0; x <= 40; x++) seg.push(x, 0, -4, x, 0, 4); for (const z of [-4, 4, 0]) seg.push(0, 0, z, 40, 0, z);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3)); world.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff })));
  for (let x = 5; x <= 40; x += 5) { const l = sprite(x + ' m'); l.position.set(x, 0.25, -4.2); world.add(l); }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40), new THREE.MeshBasicMaterial({ color: 0xd63a24, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.set(8, 0.005, 0); world.add(ring);
  shadow = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20), new THREE.MeshBasicMaterial({ color: 0x10324b, transparent: true, opacity: 0.3 })); shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
  plane = new THREE.Group(); scene.add(plane);
  trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xd63a24 })); trail.frustumCulled = false; scene.add(trail);
  ghost = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xd63a24, transparent: true, opacity: 0.35 })); ghost.frustumCulled = false; ghost.visible = false; scene.add(ghost);
}
function makePlane() {
  if (!ren) return; while (plane.children.length) { const c = plane.children.pop(); c.geometry.dispose(); }
  const pos = [], col = [], edge = [], hinge = 0.15 * M.top, wh = new THREE.Color(0xffffff), bl = new THREE.Color(0x9fd0ee);
  M.pieces.forEach((pc, i) => {
    const cx = pc.p.reduce((a, q) => a + q[0], 0) / pc.p.length, wing = Math.abs(cx) > D.body, s = cx < 0 ? -1 : 1;
    const parts = wing ? [Aero.clip(pc.p, 0, hinge, 0, 1), Aero.clip(pc.p, 0, hinge, 0, -1)] : [pc.p];
    for (const p of parts) {
      if (p.length < 3) continue;
      const V = p.map(q => { const u = Math.abs(q[0]) < 1e-6 ? s * 1e-6 : q[0], r = Aero.place(D, M.S, u, q[1], M.gam); let y = r[1] + (wing ? i * 0.00012 : 0), z = r[2] + (wing ? 0 : s * (0.0006 + i * 0.00008)); if (wing && q[1] < hinge) y += (hinge - q[1]) / 1000 * Math.sin((D.elev + s * D.twist / 2) * RAD); return [r[0] - M.cm[0], y - M.cm[1], z - M.cm[2]]; });
      for (let k = 1; k + 1 < V.length; k++) for (const w of [V[0], V[k], V[k + 1]]) { pos.push(...w); const c = pc.back ? bl : wh; col.push(c.r, c.g, c.b); }
      V.forEach((a, k) => edge.push(...a, ...V[(k + 1) % V.length]));
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  plane.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
  const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3)); plane.add(new THREE.LineSegments(e, new THREE.LineBasicMaterial({ color: 0x47708c }))); dirty = true;
}
function setCam(m) { camMode = m; for (const k of ['look', 'chase', 'side']) $('c-' + k).setAttribute('aria-pressed', k === m); dirty = true; }
for (const k of ['look', 'chase', 'side']) $('c-' + k).onclick = () => setCam(k);
let drag = null, look = { yaw: 0, pitch: 0 };
$('gl').onpointerdown = e => { drag = [e.clientX, e.clientY]; $('gl').setPointerCapture(e.pointerId); };
$('gl').onpointermove = e => { if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag = [e.clientX, e.clientY]; if (arOn) { look.yaw += dx * 0.004; look.pitch = clamp(look.pitch + dy * 0.004, -1.4, 1.4); } else { orbit.a += dx * 0.01; orbit.e = clamp(orbit.e + dy * 0.01, -1.3, 1.5); if (camMode !== 'look') setCam('look'); } dirty = true; };
$('gl').onpointerup = $('gl').onpointercancel = () => { drag = null; };

// ---------- 飛行與播放 ----------
function stopFlight() { flying = null; R = null; pbShow(); if (ren) { trail.visible = ghost.visible = false; plane.position.set(0, 1, 0); plane.quaternion.identity(); } dirty = true; }
function fly(remote, extra) {
  const m = remote && !remote.same ? Aero.build(remote.d) : M, l = remote ? remote.l : { ...L, ...extra };
  if (remote && !remote.same) { M = m; D = remote.d; Z = Aero.analyse(M); syncD(); setMode(modeOf(D), 'check'); marks(); step = 0; drawStep(); makePlane(); }
  R = Aero.fly(M, l); R.l = l; flying = { t: 0, last: performance.now(), play: true, done: false }; pbShow(); if (camMode === 'look') setCam('chase');
  if (ren) { const p = new Float32Array(R.tr.length * 3); R.tr.forEach((r, i) => p.set([r[1], r[2], r[3]], i * 3)); trail.geometry.dispose(); trail.geometry = new THREE.BufferGeometry(); trail.geometry.setAttribute('position', new THREE.BufferAttribute(p, 3)); trail.visible = true; ghost.geometry.dispose(); ghost.geometry = trail.geometry.clone(); ghost.visible = false; }
  if (!remote) { sendLaunch(l); if (l.wind === 0) { best.d = Math.max(best.d || 0, R.dist); best.t = Math.max(best.t || 0, R.t); if (Math.hypot(R.dist - 8, R.side) < 0.5) best.ring = true; store.set('best', best); } }
}
function goals() { const g = [['飛過 10 m', (best.d || 0) >= 10, `最佳 ${f1(best.d || 0)} m`], ['滯空 3 秒', (best.t || 0) >= 3, `最佳 ${f1(best.t || 0)} s`], ['落進 8 m 紅圈', !!best.ring, '圈半徑 0.5 m，無風']]; $('goals').innerHTML = g.map(x => `<p><b>${x[1] ? '已達成' : '未達成'}</b>　${x[0]} <small>${x[2]}</small></p>`).join(''); }
$('launch').onclick = () => fly();
function auto(goal, b) { b.disabled = true; hud('計算中…'); setTimeout(() => { push(); const o = Aero.optimise(D, L, goal), a = D; setDesign({ ...o }); const ch = [['elev', '後緣', '°'], ['clip', '配重', ' g']].filter(k => a[k[0]] !== o[k[0]]).map(k => `${k[1]} ${f1(a[k[0]])} 改為 ${f1(o[k[0]])}${k[2]}`).join('，'); fly(); flying.note = ch || '目前設定已是附近最佳'; b.disabled = false; }, 30); }
$('opt-d').onclick = e => auto('dist', e.target); $('opt-t').onclick = e => auto('time', e.target);

// ---------- 軌跡播放列 ----------
const RATES = [1, 0.5, 0.25, 2]; let rate = 0;
function pbShow() { const on = !!(R && flying); $('pb').hidden = !on; $('view').classList.toggle('pb', on); if (!on) return; $('pb-t').max = Math.round(R.t * 100); $('pb-play').textContent = flying.play ? '暫停' : flying.t >= R.t ? '重播' : '繼續'; }
$('pb-play').onclick = () => { if (!flying) return; if (flying.play) flying.play = false; else { if (flying.t >= R.t) { flying.t = 0; if (camMode === 'look' && !arOn) setCam('chase'); } flying.play = true; flying.last = performance.now(); } pbShow(); };
$('pb-t').oninput = e => { if (!flying) return; if (camMode === 'look' && !arOn) setCam('chase'); flying.play = false; flying.t = Math.min(R.t, +e.target.value / 100); flying.seek = true; pbShow(); };
$('pb-rate').onclick = () => { rate = (rate + 1) % RATES.length; $('pb-rate').textContent = ['1×', '0.5×', '0.25×', '2×'][rate]; };

// ---------- 甩動飛行紀錄：存設計與出手條件，重播時重算，結果相同 ----------
const okRec = x => !!x && okDesign(x.d) && !!x.l && okNum(x.l, FLY) && Number.isFinite(x.at) && [x.dist, x.t, x.peak].every(Number.isFinite), getLog = () => { const g = store.get('log', []); return Array.isArray(g) ? g.filter(okRec) : []; };
function addLog(peak) { const n = D.name || (D.folds ? '自訂設計' : '自訂機型'), g = getLog(); g.unshift({ at: Date.now(), n, nid: D.nid, d: cleanD(D), l: pickL(R.l), dist: R.dist, t: R.t, peak }); store.set('log', g.slice(0, 20)); drawLog(); }
function replayLog(x) {
  const same = JSON.stringify(cleanD(D)) === JSON.stringify(cleanD(x.d)); if (same) fly({ same: true, d: D, l: pickL(x.l) }); else { push(); fly({ d: { ...cleanD(x.d), name: x.n, ...(x.nid ? { nid: x.nid } : {}) }, l: pickL(x.l) }); }
  flying.note = '重播紀錄'; Object.assign(L, { v: x.l.v, el: x.l.el, bank: x.l.bank, h: x.l.h, wind: x.l.wind }); syncS(FLY, L); $('main').scrollTop = 0;
}
function drawLog() {
  const g = getLog(), p2 = x => String(x).padStart(2, '0'); $('logempty').hidden = g.length > 0;
  $('log').replaceChildren(...g.map((x, i) => {
    const li = document.createElement('li'), d = document.createElement('div'), b = document.createElement('b'), m = document.createElement('small'), go = document.createElement('button'), del = document.createElement('button'), t = new Date(x.at);
    b.textContent = `${f1(x.dist)} m，${f1(x.t)} s`; m.textContent = `${t.getMonth() + 1}/${t.getDate()} ${p2(t.getHours())}:${p2(t.getMinutes())}　${String(x.n).slice(0, 20)}　最大 ${f1(x.peak)} m/s²，初速 ${f1(x.l.v)} m/s，仰角 ${Math.round(x.l.el)}°`; d.append(b, m);
    go.textContent = '重播'; go.setAttribute('aria-label', `重播第 ${i + 1} 筆`); go.onclick = () => replayLog(x); del.textContent = '刪除'; del.setAttribute('aria-label', `刪除第 ${i + 1} 筆`); del.onclick = () => { store.set('log', getLog().filter(y => y.at !== x.at)); drawLog(); }; li.append(d, go, del); return li;
  }));
}

function frame(now) {
  requestAnimationFrame(frame);
  let r = null;
  if (flying && R) {
    const dt = clamp((now - flying.last) / 1000, 0, 0.25); flying.last = now; if (flying.play) flying.t = Math.min(R.t, flying.t + dt * RATES[rate]);
    if (flying.play || flying.seek) {
      const t = flying.t, i = Math.min(R.tr.length - 1, Math.max(0, Math.round(t * 100))), end = t >= R.t; r = R.tr[i]; flying.seek = false; $('pb-t').value = Math.round(t * 100);
      if (end) { hud(`${f1(R.dist)} m，滯空 ${f1(R.t)} s${Math.abs(R.side) < 0.05 ? '' : `，偏${R.side < 0 ? '左' : '右'} ${f1(Math.abs(R.side))} m`}` + (flying.note ? '。' + flying.note : '')); if (!flying.done) { flying.done = true; goals(); } if (ren) ghost.visible = true; if (flying.play) { flying.play = false; pbShow(); } }
      else hud(`${f1(t)} s　${f1(r[1])} m　高 ${f1(Math.max(0, r[2]))} m　${f1(r[8])} m/s`);
      dirty = true; if (ren) { plane.position.set(r[1], Math.max(0.03, r[2]), r[3]); plane.quaternion.set(r[5], r[6], r[7], r[4]); trail.geometry.setDrawRange(0, i + 1); }
    }
  }
  if (!ren) return;
  const w = $('view').clientWidth, h = $('view').clientHeight; if (ren.w !== w || ren.h !== h) { ren.w = w; ren.h = h; ren.setSize(w, h, false); cam.aspect = w / h; dirty = true; }
  if (arOn) dirty = true; if (!dirty) return; dirty = false;
  const p = plane.position; shadow.position.set(p.x, 0.008, p.z); shadow.visible = p.y < 4;
  if (arOn) {
    cam.fov = 58; if (role === 'obs') cam.position.set(AR.along, 1.5, AR.dist); else cam.position.set(-0.4, 1.6, 0);
    arPose(cam);
  } else {
    cam.fov = 50;
    if (camMode === 'look') { const c = Math.cos(orbit.e) * orbit.r; cam.position.set(p.x + c * Math.cos(orbit.a), p.y + orbit.r * Math.sin(orbit.e), p.z + c * Math.sin(orbit.a)); cam.lookAt(p.x, p.y - 0.01, p.z); }
    else if (camMode === 'chase') { cam.position.set(p.x - 1.1, p.y + 0.38, p.z + 0.35); cam.lookAt(p.x + 0.6, p.y, p.z); }
    else { const d = R ? Math.max(5, R.dist) : 8, s = Math.max(d / cam.aspect, 3.4) / 2 / Math.tan(25 * RAD) * 1.12; cam.position.set(d / 2, 1.9, s); cam.lookAt(d / 2, 1.3, 0); }
  }
  world.visible = arOn ? !camLive : camMode !== 'look'; shadow.visible = shadow.visible && (arOn || camMode !== 'look'); plane.scale.setScalar(camMode === 'side' && !arOn ? 3 : 1);
  cam.updateProjectionMatrix(); ren.render(scene, cam);
}

// ---------- 動作感測 ----------
const UA = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /Android/.test(UA);
const inApp = (/\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|Threads|Twitter|; wv\)/.exec(UA) || [])[0];
const motion = { ok: false, perm: '尚未要求', operm: '尚未要求', n: 0, t0: 0, hz: 0, lin: null, a: [0, 0, 0], up: [0, 0, 1], w: [0, 0, 0] };
let ori = null, rec = null, grav = null, lastT = 0, fresh = 0;
/* 統一成 Android／W3C 慣例：x 右、y 手機上緣、z 螢幕朝外；iOS 加速度正負號相反。
   裝置沒有線性加速度時，用陀螺儀推算重力方向再扣除。 */
function onMotion(e) {
  const g = e.accelerationIncludingGravity; if (!g || g.x === null || g.x === undefined) return;
  const s = ios ? -1 : 1, G3 = [g.x * s, g.y * s, g.z * s], r = e.rotationRate, w = r && r.alpha !== null && r.alpha !== undefined ? [r.alpha * RAD, r.beta * RAD, r.gamma * RAD] : [0, 0, 0];
  const t = e.timeStamp || performance.now(), dt = lastT ? clamp((t - lastT) / 1000, 0, 0.05) : 0; lastT = t;
  const l = e.acceleration, lin = !!l && l.x !== null && l.x !== undefined; let a, up;
  if (lin) { a = [l.x * s, l.y * s, l.z * s]; up = G3.map((x, i) => x - a[i]); }
  else {
    if (!grav) grav = G3.slice();
    const c = [w[1] * grav[2] - w[2] * grav[1], w[2] * grav[0] - w[0] * grav[2], w[0] * grav[1] - w[1] * grav[0]]; grav = grav.map((x, i) => x - c[i] * dt);
    const k = Math.abs(Math.hypot(...G3) - 9.81) < 0.8 ? 0.04 : 0.001; grav = grav.map((x, i) => x + (G3[i] - x) * k); a = G3.map((x, i) => x - grav[i]); up = grav;
  }
  const n = Math.hypot(...up) || 1; up = up.map(x => x / n);
  Object.assign(motion, { a, up, w, lin, last: performance.now() }); motion.n++;
  if (!motion.ok) { motion.ok = true; motion.t0 = performance.now(); motion.n = 0; imuState(); }
  else motion.hz = motion.n / Math.max(0.2, (performance.now() - motion.t0) / 1000);
  if (rec) rec.push({ t, a, up, w });
}
addEventListener('devicemotion', onMotion);
addEventListener('deviceorientation', e => { if (e.alpha !== null && e.alpha !== undefined) ori = e; });
/* iOS 只在「點擊完成」的事件裡接受授權要求，而且必須同步呼叫，前面不能有 await。
   所以這個函式只能直接從 click 呼叫，不能放在 pointerdown。 */
function enableMotion() {
  const ask = E => { try { return typeof E !== 'undefined' && E.requestPermission ? E.requestPermission().catch(e => e.name || 'error') : Promise.resolve(typeof E === 'undefined' ? 'unsupported' : 'not-needed'); } catch (e) { return Promise.resolve(e.name || 'error'); } };
  const a = ask(window.DeviceMotionEvent), b = ask(window.DeviceOrientationEvent);
  $('imu-st').textContent = '要求授權中…';
  return Promise.all([a, b]).then(async ([x, y]) => { motion.perm = x; motion.operm = y; for (let i = 0; i < 15 && !motion.ok; i++) await new Promise(r => setTimeout(r, 100)); imuState(true); return motion.ok; });
}
function imuState(tried) {
  const h = $('imu-help'); $('imu-live').hidden = !motion.ok; $('imu-on').hidden = motion.ok;
  if (motion.ok) { $('imu-st').textContent = '感測器已啟用'; h.hidden = true; return; }
  if (!tried) return; const L = [];
  if (inApp) L.push('你正在其他 App 的內建瀏覽器裡。點選單，選「用 Safari 開啟」或「用 Chrome 開啟」。');
  if (!window.isSecureContext) L.push('這個網址不是 https，瀏覽器會停用感測器。請改用 https 網址。');
  if (motion.perm === 'unsupported') L.push('這個瀏覽器沒有動作感測功能。');
  if (motion.perm === 'denied') L.push('授權被拒絕過，iPhone 會記住這個選擇，不再跳出詢問。完全關閉 Safari（從多工畫面往上滑掉）再開啟本頁，按「啟用」後選「允許」。', '仍然不行：到「設定 → App → Safari → 進階 → 網站資料」刪除 github.io 的資料，再試一次。');
  if (motion.perm === 'NotAllowedError') L.push('瀏覽器沒有接受這次點擊。請再按一次「啟用動作感測」。');
  if (motion.perm === 'granted') L.push('已經允許，但沒有收到資料。請重新整理頁面，再按一次啟用。');
  if (motion.perm === 'not-needed') L.push(android ? '點網址列左邊的圖示，選「權限」或「網站設定」，把「動作感應器」改成允許，然後重新整理。' : '這台裝置沒有送出感測資料，電腦通常沒有感測器。請用手機開啟。');
  $('imu-st').textContent = '尚未收到感測資料'; h.hidden = false; h.replaceChildren(...(L.length ? L : ['請重新整理頁面，再按一次啟用。']).map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
}
const deg = x => Math.round(x / RAD), pitchOf = u => Math.asin(clamp(u[1], -1, 1)) / RAD, rollOf = u => Math.atan2(-u[0], Math.abs(u[2])) / RAD;
setInterval(() => {
  if (tab !== 'fly') return;
  if (motion.ok) { if (performance.now() - motion.last > 2000) $('imu-st').textContent = '感測資料中斷，請重新整理頁面'; $('imu-live').innerHTML = [['仰角', Math.round(pitchOf(motion.up)) + '°'], ['滾轉', Math.round(rollOf(motion.up)) + '°'], ['前向加速度', f1(motion.a[1]) + ' m/s²'], ['取樣率', Math.round(motion.hz) + ' Hz']].map(n => `<div><b>${n[1]}</b><span>${n[0]}</span></div>`).join(''); }
  $('imu-diag').textContent = `https：${window.isSecureContext ? '是' : '否'}\n動作授權：${motion.perm}\n方向授權：${motion.operm}\n收到資料：${motion.ok ? '是' : '否'}，${Math.round(motion.hz)} Hz\n線性加速度：${motion.lin === null ? '未知' : motion.lin ? '裝置提供' : '由程式推算'}\n方向資料：${ori ? '有' : '無'}\n內嵌瀏覽器：${inApp || '否'}\n${UA}`;
}, 200);
$('imu-on').onclick = () => { enableMotion(); };
$('diag-copy').onclick = async () => { try { await navigator.clipboard.writeText($('imu-diag').textContent); $('diag-copy').textContent = '已複製'; } catch (e) { $('diag-copy').textContent = '請長按上方文字複製'; } };

/* 5 秒紀錄 → 出手條件。
   1. 找手機長軸方向（往前）的最大加速度；不用合加速度，因為揮完煞車的那一下常常更大。
   2. 姿態（仰角、滾轉）取最大加速度那一刻。
   3. 初速 = 從揮動前的靜止點積分到往前加速結束；找不到靜止點就從這次加速的起點積分。 */
const WIN = 5, MINA = 6;
function swingToLaunch(s) {
  if (s.length < 10) return null; const t0 = s[0].t, T = s.map(q => (q.t - t0) / 1000), F = s.map(q => q.a[1]);
  let k = -1; for (let i = 0; i < s.length; i++) if (T[i] > 0.3 && (k < 0 || F[i] > F[k])) k = i; // 前 0.3 秒是點按鈕的震動
  if (k < 0) return null; const tr = T.map((t, i) => [t, F[i]]), base = { tr, peak: F[k], tPeak: T[k] }; if (F[k] < MINA) return base;
  let e = k; while (e < s.length - 1 && F[e] > 0) e++;                       // 往前加速結束 = 出手
  let b = k; while (b > 0 && F[b - 1] > 0) b--; let rest = -1, q = k;          // 這次加速的起點
  for (let i = k; i > 0 && T[k] - T[i] < 2; i--) { if (Math.hypot(...s[i].a) < 0.8 && Math.hypot(...s[i].w) < 0.6) { if (rest < 0) q = i; rest = i; if (T[q] - T[i] >= 0.12) break; } else rest = -1; }
  const from = rest >= 0 && T[q] - T[rest] >= 0.12 ? q : b;
  const comp = x => { const u = x.up, y = [-u[1] * u[0], 1 - u[1] * u[1], -u[1] * u[2]], n = Math.hypot(...y) || 1; return [(x.a[0] * y[0] + x.a[1] * y[1] + x.a[2] * y[2]) / n, x.a[0] * u[0] + x.a[1] * u[1] + x.a[2] * u[2]]; };
  let vh = 0, vz = 0, p = comp(s[from]); for (let i = from + 1; i <= e; i++) { const dt = clamp(T[i] - T[i - 1], 0, 0.05), c = comp(s[i]); vh += (c[0] + p[0]) / 2 * dt; vz += (c[1] + p[1]) / 2 * dt; p = c; }
  return { ...base, v: Math.hypot(vh, vz), el: pitchOf(s[k].up), bank: rollOf(s[k].up), w: [s[e].w[1], s[e].w[2], s[e].w[0]], tRel: T[e] };
}
window.AeroTest = { swingToLaunch, onMotion, motion };
function drawSwing(l) {
  const e = $('imu-chart'); e.removeAttribute('hidden'); const [, W, H] = svgSize('imu-chart'), lo = Math.min(-5, ...l.tr.map(p => p[1])), hi = Math.max(10, ...l.tr.map(p => p[1])), x = t => 34 + t / WIN * (W - 50), y = v => 28 + (hi - v) / (hi - lo) * (H - 58), px = x(l.tPeak);
  e.innerHTML = `<text x="8" y="16">往前加速度 m/s²</text><line x1="34" x2="${W - 16}" y1="${y(0)}" y2="${y(0)}" style="stroke:var(--mute)"/><text x="18" y="${y(0) + 5}">0</text>` + [1, 2, 3, 4, 5].map(t => `<text x="${x(t)}" y="${H - 8}" text-anchor="middle">${t}${t === 5 ? ' s' : ''}</text>`).join('') + `<polyline points="${l.tr.map(p => x(Math.min(WIN, p[0])).toFixed(1) + ',' + y(p[1]).toFixed(1)).join(' ')}" style="fill:none;stroke:light-dark(#1b6fa8,#7cc0ea);stroke-width:2.5"/><circle cx="${px}" cy="${y(l.peak)}" r="6" style="fill:var(--red)"/><text x="${px + (px > W * 0.6 ? -10 : 10)}" y="${y(l.peak) + 5}" text-anchor="${px > W * 0.6 ? 'end' : 'start'}" style="fill:var(--red);font-weight:700">最大 ${f1(l.peak)}</text>`;
}
const sw = $('swing'), sm = t => { $('swingmsg').textContent = t; }, SWT = '開始 5 秒偵測'; let swT = null, ac = null;
function beep(f, d) { try { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = 0.15; o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch (e) { } try { if (navigator.vibrate) navigator.vibrate(d * 1000); } catch (e) { } }
function stopSwing(t) { clearInterval(swT); swT = null; rec = null; sw.textContent = SWT; sw.setAttribute('aria-pressed', false); if (t) sm(t); }
function startSwing() {
  rec = []; const t0 = performance.now(); sm('往手機上緣的方向揮出去，手機要握緊。時間到會自動模擬。'); sw.setAttribute('aria-pressed', true); beep(880, 0.12);
  const tick = () => { const left = WIN - (performance.now() - t0) / 1000; if (left > 0) { sw.textContent = `偵測中，剩 ${left.toFixed(1)} 秒`; return; } const s = rec; stopSwing(); beep(520, 0.25); useSwing(s); };
  swT = setInterval(tick, 100); tick();
}
sw.onclick = () => { // 授權與聲音都要在點擊當下同步啟動
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { }
  if (swT) { stopSwing('已取消。'); return; }
  if (motion.ok) { startSwing(); return; }
  sm('正在要求感測器授權…'); enableMotion().then(ok => { if (ok && !swT) startSwing(); else if (!ok) sm('還沒收到感測資料，請看上方說明。'); });
};
document.addEventListener('visibilitychange', () => { if (document.hidden && swT) stopSwing('畫面被切走，偵測已取消。'); });
function useSwing(s) {
  const l = swingToLaunch(s); if (l) drawSwing(l);
  if (!l) { sm('5 秒內沒有收到足夠的感測資料，請再試一次。'); return; }
  if (!l.v || l.v < 1) { sm(`沒有測到明顯的射出動作（往前最大加速度 ${f1(l.peak)} m/s²，至少要 ${MINA}）。手機上緣朝前，再揮一次。`); return; }
  L.v = clamp(Math.round(l.v * 10) / 10, 2, 14); L.el = clamp(Math.round(l.el), -20, 60); L.bank = clamp(Math.round(l.bank), -45, 45); syncS(FLY, L); store.set('launch', L);
  const use = $('imu-rate').checked, w = l.w.map(x => clamp(x, -12, 12)), lim = [];
  if (l.v > 14) lim.push('速度以上限 14 m/s 模擬'); if (l.v < 2) lim.push('速度以下限 2 m/s 模擬'); if (l.el > 60 || l.el < -20) lim.push(`仰角以 ${L.el}° 模擬`); if (Math.abs(l.bank) > 45) lim.push(`滾轉以 ${L.bank}° 模擬`);
  sm(`最大加速度 ${f1(l.peak)} m/s²（${f1(l.peak / 9.81)} g，第 ${f1(l.tPeak)} 秒）。當時姿態：仰角 ${Math.round(l.el)}°，滾轉 ${Math.round(l.bank)}°。換算初速 ${f1(l.v)} m/s。` + (lim.length ? lim.join('，') + '。' : ''));
  fly(null, use ? { w } : null); addLog(l.peak);
}

// ---------- 設計模式：各國摺法與自訂 ----------
const modeOf = d => d.nid && NATIONS.some(n => n.id === d.nid) ? 'nation' : d.folds ? 'custom' : 'preset';
let mode = 'preset';
function setMode(m, st) { mode = m; document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); $('presets').hidden = m !== 'preset'; $('nationbox').hidden = m !== 'nation'; $('editor').hidden = m !== 'custom'; $('to-custom').hidden = m === 'custom'; if (m === 'custom') openEditor(st); else wizShow(); marks(); $('main').scrollTop = 0; }
function marks() { document.querySelectorAll('#presets button').forEach(b => b.setAttribute('aria-pressed', !D.folds && Aero.PRESETS[b.dataset.k].name === D.name)); document.querySelectorAll('#nations button').forEach(b => b.setAttribute('aria-pressed', b.dataset.n === D.nid)); const n = NATIONS.find(x => x.id === D.nid), p = $('natinfo'); p.replaceChildren(); if (n) { const a = document.createElement('a'); a.href = n.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = n.src; p.append(`${n.country}：${n.name}（${n.orig}）。摺法整理自 `, a, `。來源沒寫、由本工具估計或加上的部分：${n.est}。`); } }
$('nations').innerHTML = NATIONS.map(n => `<button data-n="${n.id}">${n.country}</button>`).join('');
function pickNation(id) { const n = NATIONS.find(x => x.id === id); push(); step = 0; setDesign({ ...n.d, folds: n.d.folds.map(f => ({ ...f })), nid: id, name: n.name }); setMode('nation'); }
$('nations').onclick = e => { if (e.target.dataset.n) pickNation(e.target.dataset.n); };
$('modes').onclick = e => { const m = e.target.dataset.m; if (!m || m === mode) return; if (m === 'nation') { if (!D.nid) pickNation('jp'); else setMode(m); } else if (m === 'preset') { if (D.folds) { push(); step = 0; setDesign({ ...Aero.PRESETS.glider }); } setMode(m); } else { const d = store.get('draft', null); toCustom(d && okDesign(d) && d.folds ? d : null); } };
/* 把任何設計轉成摺線清單：現成機型依參數展開成同樣的摺線 */
function asFolds(d) {
  if (d.folds) return d.folds.map(cleanFold); const F = []; let top = d.L, th = 45;
  const hz = v => ({ a: [-100, v], b: [100, v], m: [0, v + 1], s: 1 });
  for (let i = 0; i < d.roll; i++) { top -= d.rollD; F.push(hz(top)); }
  for (let i = 0; i < d.corners; i++, th /= 2) { const r = th * RAD, b = d.nose; F.push({ a: [b, top], b: [b + 100 * Math.sin(r), top - 100 * Math.cos(r)], m: [b + 100, top], s: 1 }); }
  if (d.tip > 0) F.push(hz(top - d.tip)); return F;
}
const bare = () => { const { nid, name, roll, rollD, corners, nose, tip, ...r } = D; return r; };
function toCustom(d) { push(); step = 0; setDesign(d ? { ...d } : { ...bare(), W: 210, L: 297, folds: [], body: 20, winglet: 10, elev: 3, gamma: 10, twist: 0, clip: 0 }); setMode('custom', d ? 'fold' : 'paper'); }
$('to-custom').onclick = () => { const d = { ...bare(), folds: asFolds(D) }; push(); step = 0; setDesign(d); setMode('custom', 'fold'); };

// ---------- 自訂設計 SOP：選紙 → 摺紙 → 機翼 → 調整 → 檢查 ----------
const ST = [
  ['paper', '選紙', '選擇紙張', '選好尺寸、方向和紙重。換紙會清掉已經摺好的步驟。'],
  ['fold', '摺紙', '', ''],
  ['wing', '機翼', '決定機身與機翼', '紅線是機翼和小翼的摺線。機身越高越好拿，但機翼會變小；小翼讓飛機不容易轉圈。'],
  ['trim', '調整', '調整飛行姿態', '後緣往上扳會抬頭，配重讓重心往前，上反角幫助左右回正。看上方的滑翔比變化。'],
  ['check', '檢查', '檢查並試飛', '沒通過的項目可以直接跳回去改。下面是完整的摺紙步驟，照著摺就能做出實機。']];
let E = { folds: [], at: 0, st: 'paper', a: null, b: null, side: 1 }, edDrag = null;
const layersAt = n => E.folds.slice(0, n).reduce((L, f, i) => Aero.applyFold(L, f, i), Aero.sheet(D)), layersNow = () => layersAt(E.st === 'fold' ? E.at : E.folds.length);
function openEditor(st) { E = { folds: (D.folds || []).map(cleanFold), at: (D.folds || []).length, st: st || E.st, a: null, b: null, side: 1 }; if (!E.folds.length && E.st !== 'paper') E.st = 'fold'; $('paper').value = `${D.W}x${D.L}`; savedList(); goSt(E.st); }
function goSt(k) { E.st = k; E.a = E.b = null; E.side = 1; edDrag = null; $('ed-err').textContent = ''; if (k === 'fold') loadFold(E.folds.length); if (k === 'check') { step = 0; drawStep(); drawChecks(); } wizShow(); }
function wizShow() { // 每一步只留下該用的控制項
  $('app').classList.toggle('wiz', mode === 'custom' && tab === 'fold' && !arOn); const c = mode === 'custom', k = c ? E.st : '', vis = (id, v) => $(id).toggleAttribute('hidden', !v);
  vis('stepbox', !c || k === 'check'); vis('foot', !c || k === 'paper'); vis('undo', !c); vis('orient', mode === 'preset' || k === 'paper'); vis('paperlab', c); vis('wiznav', c);
  for (const w of WING) $('i-' + w[0]).closest('.ctl').hidden = c && !(k === 'wing' ? ['body', 'winglet'] : k === 'trim' ? ['gamma', 'elev', 'twist', 'clip'] : []).includes(w[0]);
  if (!c) return; const n = ST.findIndex(x => x[0] === k), can = E.folds.length > 0;
  $('wizbar').innerHTML = ST.map((x, i) => `<li><button data-s="${x[0]}" class="${i < n ? 'done' : ''}" ${i === n ? 'aria-current="step"' : ''} ${i > 1 && !can ? 'disabled' : ''}>${x[1]}</button></li>`).join('');
  $('wt').textContent = k === 'fold' ? (E.at < E.folds.length ? `修改第 ${E.at + 1} 摺` : `第 ${E.at + 1} 摺`) : ST[n][2];
  $('wh').textContent = k === 'fold' ? (E.at < E.folds.length ? '調整紅線後按「更新這一摺」，後面的步驟會自動重算。' : E.at ? '繼續摺，或按「下一步」去做機翼。' : '用下方按鈕選常見摺法，或直接在紙上拖一條線。紅色區域會翻過去。') : ST[n][3];
  for (const id of ['folds', 'edpick', 'edopt']) vis(id, k === 'fold'); vis('ed', k === 'fold' || k === 'wing'); vis('checkbox', k === 'check'); vis('saved', k === 'paper' || k === 'check');
  $('w-prev').disabled = n === 0; $('w-next').textContent = k === 'check' ? '飛飛看' : '下一步'; $('w-next').disabled = k === 'fold' && !can;
  drawEd();
}
$('wizbar').onclick = e => { if (e.target.dataset.s) { goSt(e.target.dataset.s); $('main').scrollTop = 0; } };
$('w-prev').onclick = () => { goSt(ST[Math.max(0, ST.findIndex(x => x[0] === E.st) - 1)][0]); $('main').scrollTop = 0; };
$('w-next').onclick = () => {
  if (E.st === 'check') { show('fly'); fly(); return; }
  if (E.st === 'fold' && curFold()) { $('ed-err').textContent = `紅線還沒摺。按「${$('e-do').textContent}」套用，或點清單上的「＋」放棄這條線。`; return; }
  goSt(ST[ST.findIndex(x => x[0] === E.st) + 1][0]); $('main').scrollTop = 0;
};
/* 載入第 i 摺來修改；i 等於總數時是新的一摺 */
function loadFold(i) {
  E.at = i; const f = E.folds[i]; E.a = f ? f.a.slice() : null; E.b = f ? f.b.slice() : null; E.side = 1; $('e-sym').checked = f ? !!f.s : true; $('e-back').checked = !!(f && f.k); $('e-only').checked = !!(f && f.on >= 0 && f.on === i - 1); E.on = f && f.on >= 0 && f.on !== i - 1 ? f.on : undefined; $('ed-err').textContent = '';
  if (f) { const c = curFold(), sg = m => Math.sign((m[0] - f.a[0]) * (f.a[1] - f.b[1]) + (m[1] - f.a[1]) * (f.b[0] - f.a[0])); if (c && sg(c.m) !== sg(f.m)) E.side = -1; }
}
$('folds').onclick = e => { const i = e.target.dataset.i; if (i !== undefined) { loadFold(+i); wizShow(); } };
function tip() { // 摺完每一步給的提示
  if (!E.folds.length) return ''; const sm = Z.sm * 100; if (D.folds !== E.folds && (D.folds || []).length !== E.folds.length) return ''; if (sm < 1) return `摺到第 ${E.folds.length} 摺：重心還太後面，機頭再多摺一些。`; if (sm < 5) return `摺到第 ${E.folds.length} 摺：重心勉強夠前面，再摺一次會更穩。`; if (sm > 25) return `摺到第 ${E.folds.length} 摺：機頭已經很重，不用再加摺。`; return `摺到第 ${E.folds.length} 摺：重心位置合適，可以進下一步。`;
}
function drawChecks() {
  const t = Z.trim, ok = [['重心', Z.sm >= 0.02, `靜穩定度 ${(Z.sm * 100).toFixed(0)}% 弦長`, '機頭多摺一次，或加配重', Z.sm >= -0.05 ? 'trim' : 'fold'], ['配平', !!t, t ? `滑翔比 ${f1(t.LD)}，滑翔速度 ${f1(t.V)} m/s` : '', Z.sm < 0.02 ? '先修正重心' : '後緣往上扳 2° 到 4°', 'trim'], ['航向', D.winglet >= 6 || D.gamma >= 12, `小翼 ${D.winglet} mm，上反角 ${D.gamma}°`, '加 10 mm 小翼，或把上反角加到 12°', 'wing'], ['機翼硬度', Z.flexMm / (M.span * 500) < 0.2, `平飛時翼尖上彎 ${f1(Z.flexMm)} mm`, '前緣多摺一層，或換較重的紙', 'fold'], ['左右', Math.abs(D.twist) < 0.6 && E.folds.every(f => f.s || Math.abs(f.a[1] - f.b[1]) < 1e-6), '左右對稱', '有不對稱的摺線或扭轉，會偏向一側', Math.abs(D.twist) < 0.6 ? 'fold' : 'trim']];
  $('checks').innerHTML = ok.map(c => `<li><b class="${c[1] ? '' : 'no'}">${c[0]}</b><span>${c[1] ? '通過。' + c[2] : '要改：' + c[3]}</span>${c[1] ? '' : `<button data-s="${c[4]}">去改</button>`}</li>`).join('');
}
$('checks').onclick = e => { if (e.target.dataset.s) { goSt(e.target.dataset.s); $('main').scrollTop = 0; } };
$('e-auto').onclick = e => { const b = e.target; b.disabled = true; b.textContent = '計算中…'; setTimeout(() => { push(); const o = Aero.optimise(D, { ...L, wind: 0, bank: 0 }, 'dist'), was = [D.elev, D.clip]; setDesign({ ...o }); step = 0; drawStep(); drawChecks(); b.disabled = false; b.textContent = '自動調整後緣與配重'; $('savemsg').textContent = was[0] === D.elev && was[1] === D.clip ? '目前的後緣與配重已是附近最佳。' : `後緣改為 ${f1(D.elev)}°，配重改為 ${f1(D.clip)} g。`; }, 30); };
$('e-copy').onclick = async () => { const s = M.F.steps.map((x, i) => `${i + 1}. ${x.text}`).join('\n'); try { await navigator.clipboard.writeText(s); $('savemsg').textContent = '已複製，可以貼到訊息或列印。'; } catch (e) { $('savemsg').textContent = '這裡無法自動複製。'; } };

// ---------- 摺線編輯 ----------
function curFold() { // 目前的摺線；翻過去的一側預設取面積較小的那邊
  if (!E.a || !E.b || Math.hypot(E.a[0] - E.b[0], E.a[1] - E.b[1]) < 3) return null;
  const dx = E.b[0] - E.a[0], dy = E.b[1] - E.a[1], n = Math.hypot(dx, dy), N = [-dy / n, dx / n], only = $('e-only').checked && E.at ? E.at - 1 : E.on; let A1 = 0, A2 = 0;
  for (const l of layersNow()) { if (only !== undefined && l.mv !== only) continue; A1 += Aero.area(Aero.clip(l.p, E.a[0], E.a[1], -N[0], -N[1])) || 0; A2 += Aero.area(Aero.clip(l.p, E.a[0], E.a[1], N[0], N[1])) || 0; }
  if (Math.min(A1, A2) < 20) return null; const g = (A1 <= A2 ? 1 : -1) * E.side * 40;
  return { a: E.a, b: E.b, m: [E.a[0] + N[0] * g, E.a[1] + N[1] * g], ...($('e-sym').checked ? { s: 1 } : {}), ...($('e-back').checked ? { k: 1 } : {}), ...(only !== undefined ? { on: only } : {}) };
}
function drawEd() {
  if (mode !== 'custom') return;
  const H = D.L, W = D.W, L = layersNow(), fs = E.st === 'fold', f = fs ? curFold() : null, y = v => H - v; $('ed').setAttribute('viewBox', `${-W / 2 - 22} -22 ${W + 44} ${H + 44}`); let s = polys(L, H, f ? f.on : undefined) + `<line x1="0" x2="0" y1="-14" y2="${H + 14}" style="stroke:#4d6a7e;stroke-width:.8;stroke-dasharray:2 4"/>`;
  if (f) {
    const sides = [f]; if (f.s && Math.abs(f.a[1] - f.b[1]) > 1e-6) sides.push({ a: [-f.a[0], f.a[1]], b: [-f.b[0], f.b[1]], m: [-f.m[0], f.m[1]] });
    for (const g of sides) { let nx = g.a[1] - g.b[1], ny = g.b[0] - g.a[0]; const n = Math.hypot(nx, ny); nx /= n; ny /= n; if ((g.m[0] - g.a[0]) * nx + (g.m[1] - g.a[1]) * ny < 0) { nx = -nx; ny = -ny; } for (const l of L) { if (f.on >= 0 && l.mv !== f.on) continue; const p = Aero.clip(l.p, g.a[0], g.a[1], -nx, -ny); if (p.length > 2) s += `<polygon points="${p.map(q => q[0].toFixed(1) + ',' + y(q[1]).toFixed(1)).join(' ')}" style="fill:#d63a24;fill-opacity:.22"/>`; } }
    s += Aero.foldLines(f).map(l => `<line x1="${l[0]}" y1="${y(l[1])}" x2="${l[2]}" y2="${y(l[3])}" style="stroke:#d63a24;stroke-width:1.8;stroke-dasharray:7 5"/>`).join('');
  }
  if (E.st === 'wing') { const S = Aero.half(L); for (const u of [D.body, ...(D.winglet > 0 ? [S - D.winglet] : [])]) for (const g of [-1, 1]) s += `<line x1="${g * u}" x2="${g * u}" y1="-10" y2="${H + 10}" style="stroke:#d63a24;stroke-width:1.8;stroke-dasharray:7 5"/>`; }
  for (const p of fs ? [E.a, E.b] : []) if (p) s += `<circle cx="${p[0]}" cy="${y(p[1])}" r="7" style="fill:#d63a24;fill-opacity:.35;stroke:#d63a24;stroke-width:2"/>`;
  $('ed').innerHTML = s; const old = E.at < E.folds.length; $('e-do').disabled = !f; $('e-do').textContent = old ? '更新這一摺' : '摺下去'; $('e-side').disabled = !f; $('e-del').hidden = !old; $('e-only').disabled = !E.at;
  $('folds').innerHTML = E.folds.map((x, i) => `<button data-i="${i}" ${i === E.at ? 'aria-current="true"' : ''} aria-label="第 ${i + 1} 摺">${i + 1}</button>`).join('') + (E.folds.length < 20 ? `<button data-i="${E.folds.length}" ${old ? '' : 'aria-current="true"'} aria-label="新增一摺">＋</button>` : ''); $('ed-tip').textContent = f ? '' : tip();
  for (const [i, p, k] of [['ax', E.a, 0], ['ay', E.a, 1], ['bx', E.b, 0], ['by', E.b, 1]]) if (document.activeElement !== $(i)) $(i).value = p ? Math.round(p[k] * 10) / 10 : '';
}
function edPt(e) { // 螢幕座標 → 紙面 mm，吸附到頂點、中線或 1 mm
  const m = $('ed').getScreenCTM(), x = (e.clientX - m.e) / m.a, yy = D.L - (e.clientY - m.f) / m.d, r = 11 / m.a; let best = null, bd = r;
  for (const l of layersNow()) for (const q of l.p) for (const c of [q, [0, q[1]]]) { const d = Math.hypot(c[0] - x, c[1] - yy); if (d < bd) { bd = d; best = c; } }
  if (best) return best.slice(); return [Math.abs(x) < r / 2 ? 0 : clamp(Math.round(x), -D.W, D.W), clamp(Math.round(yy), -60, D.L + 60)];
}
$('ed').onpointerdown = e => { if (E.st !== 'fold') return; e.preventDefault(); $('ed-err').textContent = ''; $('ed').setPointerCapture(e.pointerId); const m = $('ed').getScreenCTM(), hit = p => p && Math.hypot((p[0]) * m.a + m.e - e.clientX, (D.L - p[1]) * m.d + m.f - e.clientY) < 24; if (hit(E.a)) edDrag = 'a'; else if (hit(E.b)) edDrag = 'b'; else { E.a = edPt(e); E.b = null; E.side = 1; edDrag = 'b'; } drawEd(); };
$('ed').onpointermove = e => { if (!edDrag) return; E[edDrag] = edPt(e); drawEd(); };
$('ed').onpointerup = $('ed').onpointercancel = () => { edDrag = null; if (E.a && !E.b) E.a = null; drawEd(); };
for (const [i, p, k] of [['ax', 'a', 0], ['ay', 'a', 1], ['bx', 'b', 0], ['by', 'b', 1]]) $(i).oninput = () => { const v = +$(i).value; if ($(i).value === '' || !Number.isFinite(v) || Math.abs(v) > 500) return; E[p] = (E[p] || [0, 0]).slice(); E[p][k] = v; drawEd(); };
for (const i of ['e-sym', 'e-back', 'e-only']) $(i).onchange = drawEd;
$('e-side').onclick = () => { E.side *= -1; drawEd(); };
$('q-corner').onclick = () => { // 最外側的斜邊（或上緣）對齊中線：取一半角度
  const L = layersNow(), T = Aero.topOf(L); let th = 0; for (const l of L) for (const q of l.p) if (Math.abs(q[0]) > 0.5) th = Math.max(th, Math.atan2(Math.abs(q[0]), T - q[1])); th /= 2; if (th < 0.05) return;
  $('e-sym').checked = true; $('e-only').checked = false; E.a = [0, T]; E.b = [Math.sin(th) * 90, T - Math.cos(th) * 90]; E.side = 1; drawEd();
};
$('q-top').onclick = () => { const v = Aero.topOf(layersNow()) - clamp(+$('q-mm').value || 20, 3, 200); $('e-only').checked = false; E.a = [-60, v]; E.b = [60, v]; E.side = 1; drawEd(); };
/* 套用摺線清單。形狀太窄時先試較小的機身與小翼，仍不行就不套用 */
function commit(F) {
  const base = { ...bare(), folds: F }; let nd = null;
  for (const p of [{}, { winglet: 0 }, { winglet: 0, body: 12 }, { winglet: 0, body: 8 }]) { try { Aero.build({ ...base, ...p }); nd = { ...base, ...p }; break; } catch (e) { } }
  if (!nd) { $('ed-err').textContent = '這樣摺完機翼太窄，飛不起來。請換一條摺線。'; return false; }
  push(); setDesign(nd); E.folds = F; store.set('draft', cleanD(D)); return true;
}
$('e-do').onclick = () => { const f = curFold(); if (!f) return; const F = E.folds.slice(), i = E.at; F[i] = f; if (!commit(F)) return; loadFold(F.length); wizShow(); };
$('e-del').onclick = () => { const i = E.at, F = E.folds.filter((_, k) => k !== i).map(f => { const { on, ...r } = f; return on === undefined || on === i ? r : { ...r, on: on > i ? on - 1 : on }; }); if (commit(F)) { loadFold(F.length); wizShow(); } };
$('paper').onchange = e => { const [W, H] = e.target.value.split('x').map(Number); push(); setDesign({ ...D, W, L: H, folds: [] }); openEditor('paper'); };
function savedList() { const S = store.get('saved', []).filter(x => x && okDesign(x.d)); $('saved').replaceChildren(...S.flatMap((x, i) => { const b = document.createElement('button'), r = document.createElement('button'); b.textContent = x.n; b.onclick = () => { push(); step = 0; setDesign({ ...x.d }); setMode('custom', 'check'); }; r.textContent = '刪除'; r.setAttribute('aria-label', '刪除 ' + x.n); r.onclick = () => { S.splice(i, 1); store.set('saved', S); savedList(); }; return [b, r]; })); }
$('e-save').onclick = () => { const S = store.get('saved', []), n = $('e-name').value.trim() || `設計 ${S.length + 1}`, k = S.findIndex(x => x.n === n), it = { n, d: cleanD(D) }; if (k >= 0) S[k] = it; else if (S.length >= 20) { $('savemsg').textContent = '最多儲存 20 個設計，請先刪除一個。'; return; } else S.push(it); store.set('saved', S); $('e-name').value = ''; $('savemsg').textContent = `已儲存「${n}」在這支手機。`; savedList(); };

// ---------- AR ----------
let role = 'obs', camLive = false, yaw0 = 0, stream = null;
const q1 = has3 ? new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2) : null;
function devQ() { const q = new THREE.Quaternion(), e = new THREE.Euler(ori.beta * RAD, ori.alpha * RAD, -ori.gamma * RAD, 'YXZ'), so = ((screen.orientation && screen.orientation.angle) || 0) * RAD; q.setFromEuler(e).multiply(q1).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -so)); return q; }
const want = () => role === 'obs' ? 0 : -Math.PI / 2; // 觀測者看 -z，投擲者看 +x
function align() { look = { yaw: 0, pitch: 0 }; if (ori && has3) { const d = new THREE.Vector3(0, 0, -1).applyQuaternion(devQ()); yaw0 = want() - Math.atan2(-d.x, -d.z); } }
function arPose(c) { const Y = new THREE.Vector3(0, 1, 0); if (ori) c.quaternion.setFromAxisAngle(Y, yaw0 + look.yaw).multiply(devQ()); else c.quaternion.setFromEuler(new THREE.Euler(look.pitch, want() + look.yaw, 0, 'YXZ')); }
async function startAR(r) {
  if (!ren) return; role = r; arOn = true; $('arx').hidden = false; $('cams').hidden = true; $('armsg').textContent = '開啟相機中…';
  const mp = enableMotion(); // 要在點擊的同一刻要求授權
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); if (!arOn) { stream.getTracks().forEach(t => t.stop()); return; } const v = $('cam'); v.srcObject = stream; v.hidden = false; await v.play(); camLive = true; } catch (e) { camLive = false; }
  const ok = await mp; await new Promise(r => setTimeout(r, 200)); align();
  $('armsg').textContent = (camLive ? '相機已開啟。' : '這裡開不了相機，改用虛擬場地。請用手機的 Safari 或 Chrome 開啟本頁。') + (ok && ori ? '把鏡頭對準飛行路徑，按「對準飛行方向」。' : '讀不到陀螺儀，請用手指拖曳畫面轉視角。');
}
function stopAR() { arOn = camLive = false; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; $('cam').hidden = true; $('cam').srcObject = null; $('arx').hidden = true; $('cams').hidden = false; dirty = true; }
$('ar-obs').onclick = () => startAR('obs'); $('ar-thr').onclick = () => startAR('thr'); $('align').onclick = align; $('arx').onclick = stopAR;

// ---------- 第二支手機（經網際網路，只傳設計與出手條件，各自重算） ----------
let room = null;
const roomMsg = t => { $('roomst').textContent = t; };
async function connect() {
  try { room = window.claude && claude.use ? await claude.use('room') : null; } catch (e) { room = null; }
  if (!room) { roomMsg('目前單機模式：這個畫面無法連線。'); return; }
  const lost = () => { room = null; roomMsg('連線已中斷，改為單機模式。'); };
  room.onPeers(c => { const n = c.peers.filter(p => !p.sameTab && p.kind === 'viewer').length; roomMsg(n ? `已連線：另有 ${n} 支裝置在場。` : '已就緒，等待第二支手機開啟本頁。'); }, lost);
  room.on('launch', m => { if (!m.sameTab && m.data) replay(m.data, '來自另一支手機'); }, () => { });
}
const okW = w => Array.isArray(w) && w.length === 3 && w.every(x => Number.isFinite(x) && Math.abs(x) <= 12);
const pickL = l => ({ v: +l.v, el: +l.el, bank: +l.bank, h: +l.h, wind: +l.wind, ...(okW(l.w) ? { w: l.w.map(Number) } : {}) });
function sendLaunch(l) { if (room) { room.emit('launch', { d: cleanD(D), l: pickL(l) }).catch(e => { if (e && e.code === 'not_permitted') roomMsg('你可以看到對方出手，但目前權限不能送出。請頁面擁有者把你的權限改成「協作者」。'); }); } }
// 外來的設計與出手條件一律當成不可信資料：只收已知欄位且在範圍內的數字
function replay(x, note) {
  const { d, l } = x || {}; if (!okDesign(d) || !l || !okNum(l, FLY)) return false;
  const nd = cleanD(d), nl = pickL(l);
  try { if (!nd.folds && nd.L - nd.roll * nd.rollD - nd.tip < 70) return false; Aero.build(nd); } catch (e) { return false; }
  push(); fly({ d: nd, l: nl }); flying.note = note; return true;
}
// ---------- 飛行碼：不需要連線的備援 ----------
const b64 = s => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unb = s => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
const enc = (d, l) => { const c = cleanD(d); if (c.folds) c.folds = c.folds.map(f => [...f.a, ...f.b, ...f.m].map(x => Math.round(x * 10) / 10).concat(f.s || 0, f.k || 0, f.on ?? -1)); return 'AP2-' + b64(JSON.stringify([c, pickL(l)])); };
function dec(s) {
  const m = /AP2-([\w-]{10,6000})/.exec(s); if (!m) return null;
  try { const [d, l] = JSON.parse(unb(m[1])); if (d.folds) d.folds = d.folds.map(f => ({ a: [f[0], f[1]], b: [f[2], f[3]], m: [f[4], f[5]], ...(f[6] ? { s: 1 } : {}), ...(f[7] ? { k: 1 } : {}), ...(f[8] >= 0 ? { on: f[8] } : {}) })); return { d, l }; } catch (e) { return null; }
}
const codeMsg = t => { $('codemsg').textContent = t; };
$('code-copy').onclick = async () => { const s = enc(D, R ? R.l : L); $('code').value = s; try { await navigator.clipboard.writeText(s); codeMsg('已複製，貼到訊息傳給對方。'); } catch (e) { $('code').select(); codeMsg('無法自動複製，請長按上方文字複製。'); } };
$('code-play').onclick = () => { const x = dec($('code').value); codeMsg(x && replay(x, '來自飛行碼') ? '正在重播。' : '這段飛行碼讀不出來，請確認整段都有貼上。'); };

// ---------- 影片描點比對 ----------
const vEl = document.createElement('video'); vEl.muted = true; vEl.playsInline = true; vEl.preload = 'auto';
let vp = { ref: [], pts: [], t: 0, ready: false }, track = null, fitR = null; const STEP = 1 / 15;
$('v-pick').onclick = () => $('v-file').click();
$('v-file').onchange = e => { const f = e.target.files[0]; if (!f) return; if (vEl.src) URL.revokeObjectURL(vEl.src); vEl.src = URL.createObjectURL(f); vp = { ref: [], pts: [], t: 0, ready: false }; $('vbox').hidden = false; $('vmsg').textContent = '讀取影片中…'; };
vEl.onerror = () => { $('vmsg').textContent = '這支影片無法讀取，請改用 MP4 或 MOV（H.264）。'; };
vEl.onloadeddata = () => { const c = $('vid'), k = Math.min(1, 960 / vEl.videoWidth); c.width = Math.round(vEl.videoWidth * k); c.height = Math.round(vEl.videoHeight * k); vp.ready = true; seek(0); };
vEl.onseeked = drawVid;
function seek(t) { vp.t = clamp(t, 0, Math.max(0, (vEl.duration || 0) - 0.01)); vEl.currentTime = vp.t || 0.001; }
function drawVid() {
  if (!vp.ready) return; const c = $('vid'), g = c.getContext('2d'), r = c.width / 90; g.drawImage(vEl, 0, 0, c.width, c.height);
  g.lineWidth = r / 2; g.strokeStyle = '#d63a24'; g.fillStyle = '#d63a24'; for (const p of vp.pts) { g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.stroke(); }
  g.strokeStyle = '#10324b'; vp.ref.forEach(p => { g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.stroke(); }); if (vp.ref.length === 2) { g.beginPath(); g.moveTo(vp.ref[0].x, vp.ref[0].y); g.lineTo(vp.ref[1].x, vp.ref[1].y); g.stroke(); }
  $('vmsg').textContent = `${f2(vp.t)} s　` + (vp.ref.length < 2 ? `點參考長度的第 ${vp.ref.length + 1} 端。` : !vp.pts.length ? '用「進一格」移到剛離手的畫面，再點飛機。' : `已描 ${vp.pts.length} 點，繼續點飛機，畫面會自動前進。`);
}
$('vid').onclick = e => { if (!vp.ready) return; const c = $('vid'), b = c.getBoundingClientRect(), p = { x: (e.clientX - b.left) / b.width * c.width, y: (e.clientY - b.top) / b.height * c.height, t: vp.t }; if (vp.ref.length < 2) { vp.ref.push(p); drawVid(); } else { vp.pts = vp.pts.filter(q => Math.abs(q.t - p.t) > 1e-3); vp.pts.push(p); vp.pts.sort((a, b) => a.t - b.t); fromVid(); seek(vp.t + STEP * +$('slow').value); } };
$('v-back').onclick = () => seek(vp.t - STEP * +$('slow').value / 2); $('v-fwd').onclick = () => seek(vp.t + STEP * +$('slow').value / 2);
$('v-undo').onclick = () => { if (vp.pts.length) { const p = vp.pts.pop(); fromVid(); seek(p.t); } else { vp.ref.pop(); drawVid(); } }; $('v-reset').onclick = () => { vp.ref = []; vp.pts = []; fromVid(); seek(0); };
$('reflen').onchange = $('slow').onchange = $('relh').onchange = () => { if (vp.pts.length) fromVid(); };
function fromVid() {
  const P = vp.pts, h = +$('relh').value || 1.5; fitR = null; $('cal').hidden = true;
  if (P.length < 2 || vp.ref.length < 2) { track = null; } else { const k = (+$('reflen').value || 1) / (Math.hypot(vp.ref[0].x - vp.ref[1].x, vp.ref[0].y - vp.ref[1].y) || 1), s = P[P.length - 1].x >= P[0].x ? 1 : -1, sl = +$('slow').value; track = P.map(p => [(p.t - P[0].t) / sl, (p.x - P[0].x) * k * s, h - (p.y - P[0].y) * k]); }
  $('fit').disabled = !track || track.length < 6; $('cmpmsg').textContent = track ? `已有 ${track.length} 點${track.length < 6 ? '，至少需要 6 點' : '，可以反推'}。` : '還沒有軌跡。描至少 6 個點，或先載入示範軌跡。'; drawCmp();
}
$('v-demo').onclick = () => { // 合成示範資料：目前設計加上較大阻力與量測雜訊
  const m = Aero.build({ ...D, cdScale: 1.35, elevBias: -0.8 }), r = Aero.fly(m, { v: 6, el: 6, h: 1.5 }); $('relh').value = 1.5; $('vbox').hidden = true; vp.pts = [];
  track = r.tr.filter((_, i) => i % 7 === 0).map((p, i) => [p[0], p[1] + (i ? Math.sin(i * 12.9) * 0.03 : 0), p[2] + (i ? Math.cos(i * 7.7) * 0.03 : 0)]); fitR = null; $('fit').disabled = false; $('cal').hidden = true;
  $('cmpmsg').textContent = `示範軌跡（合成資料，不是真實飛試）：${track.length} 點。按「反推並疊圖」。`; drawCmp();
};
$('fit').onclick = () => {
  $('fit').disabled = true; $('cmpmsg').textContent = '反推中…';
  setTimeout(() => {
    fitR = Aero.fitTrack({ ...D, cdScale: undefined, elevBias: undefined }, track, track[0][2]); $('fit').disabled = false; const f = fitR, s = [`出手 ${f1(f.v)} m/s、仰角 ${f1(f.el)}°，平均誤差 ${(f.rms * 100).toFixed(0)} cm。`];
    if (f.rms > 0.3) s.push('誤差偏大：檢查鏡頭是否垂直路徑、參考長度與飛機是否在同一平面，或飛機有明顯轉彎。');
    else { s.push(f.cdScale > 1.15 ? `實際阻力約為模型的 ${f1(f.cdScale)} 倍：壓實摺線、讓機身兩側貼合。` : f.cdScale < 0.87 ? `實際阻力約為模型的 ${f1(f.cdScale)} 倍，飛得比預測好。` : '阻力與模型相近。'); s.push(Math.abs(f.elevBias) > 0.7 ? `後緣實際比設定${f.elevBias > 0 ? '高' : '低'}約 ${f1(Math.abs(f.elevBias))}°，把後緣往${f.elevBias > 0 ? '下' : '上'}調。` : '配平與設定相近。'); $('cal').hidden = false; }
    $('cmpmsg').textContent = s.join(''); drawCmp();
  }, 30);
};
$('cal').onclick = () => { push(); setDesign({ ...D, cdScale: +fitR.cdScale.toFixed(3), elevBias: +fitR.elevBias.toFixed(2) }); $('cal').hidden = true; $('cmpmsg').textContent = '已套用修正，分析與試飛現在都用校正後的係數。'; };
$('uncal').onclick = () => { push(); const { cdScale, elevBias, ...d } = D; setDesign(d); };
function drawCmp() {
  const [e, W, H] = svgSize('cmp'), sim = fitR ? fitR.res.tr : null; if (!track) { e.innerHTML = `<line x1="34" x2="${W - 10}" y1="${H - 26}" y2="${H - 26}" style="stroke:var(--mute)"/><text x="34" y="${H - 8}">距離 m</text>`; return; }
  const xm = Math.max(3, ...track.map(p => p[1])) * 1.05, ym = Math.max(2, ...track.map(p => p[2])) * 1.1, x = v => 34 + v / xm * (W - 50), y = v => H - 26 - v / ym * (H - 44), st = xm > 12 ? 5 : xm > 5 ? 2 : 1; let s = '';
  for (let v = 0; v <= xm; v += st) s += `<text x="${x(v)}" y="${H - 8}" text-anchor="middle">${v}${v ? '' : ' m'}</text>`; for (let v = 1; v <= ym; v++) s += `<line x1="34" x2="${W - 14}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(--line)"/><text x="8" y="${y(v) + 5}">${v}</text>`;
  s += `<line x1="34" x2="${W - 14}" y1="${y(0)}" y2="${y(0)}" style="stroke:var(--mute)"/>`; if (sim) s += `<polyline points="${sim.map(p => x(p[1]).toFixed(1) + ',' + y(Math.max(0, p[2])).toFixed(1)).join(' ')}" style="fill:none;stroke:light-dark(#1b6fa8,#7cc0ea);stroke-width:3"/>`;
  s += track.map(p => `<circle cx="${x(p[1]).toFixed(1)}" cy="${y(p[2]).toFixed(1)}" r="4" style="fill:var(--red)"/>`).join('') + `<text x="${W - 14}" y="15" text-anchor="end"><tspan style="fill:var(--red);font-weight:700">● 實拍點</tspan>${sim ? '<tspan dx="8" style="fill:light-dark(#1b6fa8,#7cc0ea);font-weight:700">— 模擬</tspan>' : ''}</text>`; e.innerHTML = s;
}

// ---------- 自訂模式的捲動拖曳鈕 ----------
{
  const m = $('main'), g = $('grab'), th = $('thumb'), PAD = 6; let off = null;
  const room = () => g.clientHeight - th.offsetHeight - 2 * PAD, max = () => m.scrollHeight - m.clientHeight;
  const place = () => { const on = $('app').classList.contains('wiz') && max() > 8; if (g.hidden === on) g.hidden = !on; if (!on) return; const p = clamp(m.scrollTop / max(), 0, 1); th.style.transform = `translateY(${PAD + p * room()}px)`; g.setAttribute('aria-valuenow', Math.round(p * 100)); };
  const to = y => { m.scrollTop = clamp((y - g.getBoundingClientRect().top - PAD - off) / Math.max(1, room()), 0, 1) * max(); };
  g.onpointerdown = e => { e.preventDefault(); g.focus({ preventScroll: true }); g.setPointerCapture(e.pointerId); g.classList.add('on'); const r = th.getBoundingClientRect(); off = e.clientY >= r.top && e.clientY <= r.bottom ? e.clientY - r.top : th.offsetHeight / 2; to(e.clientY); };
  g.onpointermove = e => { if (off !== null) to(e.clientY); };
  g.onpointerup = g.onpointercancel = () => { off = null; g.classList.remove('on'); };
  g.onkeydown = e => { const d = { ArrowDown: 60, ArrowUp: -60, PageDown: m.clientHeight * 0.8, PageUp: -m.clientHeight * 0.8, Home: -1e6, End: 1e6 }[e.key]; if (d) { e.preventDefault(); m.scrollTop += d; } };
  m.addEventListener('scroll', place, { passive: true }); const ro = new ResizeObserver(place); ro.observe(m); for (const s of m.children) ro.observe(s);
  new MutationObserver(place).observe($('app'), { attributes: true, attributeFilter: ['class'] });
}

// ---------- 啟動 ----------
if (has3) init3(); syncS(FLY, L); syncS(ARC, AR); if (!setDesign(D)) setDesign({ ...Aero.PRESETS.glider }); setMode(modeOf(D), 'check'); goals(); drawLog(); show('fold'); if (!ren) hud('這個裝置無法顯示 3D，其他功能仍可使用');
new ResizeObserver(() => { if (tab === 'ana') drawAna(); if (tab === 'cmp') drawCmp(); }).observe($('main'));
requestAnimationFrame(frame); connect();
}
