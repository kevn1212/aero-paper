{
const $ = i => document.getElementById(i), RAD = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), f1 = x => x.toFixed(1), f2 = x => x.toFixed(2);
const css = n => getComputedStyle(document.body).getPropertyValue(n);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('aeropaper.' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('aeropaper.' + k, JSON.stringify(v)); } catch (e) { } } };
const FOLD = [['roll', '捲頭次數', 0, 9, 1, '次'], ['rollD', '每次捲摺', 10, 25, 1, 'mm'], ['corners', '摺角次數', 0, 2, 1, '次'], ['nose', '鈍頭半寬', 0, 40, 5, 'mm'], ['tip', '鼻尖下摺', 0, 80, 5, 'mm'], ['body', '機身高度', 12, 35, 1, 'mm'], ['winglet', '翼尖小翼', 0, 25, 1, 'mm'], ['gamma', '上反角', 0, 30, 1, '°'], ['elev', '後緣上扳', 0, 20, 0.5, '°'], ['twist', '左右扭轉差', -4, 4, 0.5, '°'], ['clip', '機頭配重', 0, 2, 0.1, 'g']];
const FLY = [['v', '出手速度', 2, 14, 0.1, 'm/s'], ['el', '發射仰角', -20, 60, 1, '°'], ['bank', '出手滾轉', -45, 45, 1, '°'], ['h', '出手高度', 0.5, 3, 0.1, 'm'], ['wind', '側風', -2, 2, 0.1, 'm/s']];
const okNum = (o, defs) => defs.every(d => Number.isFinite(o[d[0]]) && o[d[0]] >= d[2] - 1e-9 && o[d[0]] <= d[3] + 1e-9);
function okDesign(d) { return d && typeof d === 'object' && okNum(d, FOLD) && ((d.W === 210 && d.L === 297) || (d.W === 297 && d.L === 210)) && d.gsm >= 50 && d.gsm <= 150 && (d.cdScale === undefined || (d.cdScale >= 0.3 && d.cdScale <= 5)) && (d.elevBias === undefined || Math.abs(d.elevBias) <= 15); }
let D = store.get('design', null); if (!okDesign(D)) D = { ...Aero.PRESETS.glider };
let L = store.get('launch', null); if (!L || !okNum(L, FLY)) L = { v: 7, el: 8, bank: 0, h: 1.5, wind: 0 };
let AR = { dist: 5, along: 3 }, best = store.get('best', {}), undo = [], M, Z, R = null, step = 0, tab = 'fold';

// ---------- 分頁 ----------
const TABS = [['fold', '摺紙'], ['ana', '分析'], ['fly', '試飛'], ['cmp', '比對'], ['ar', 'AR 連線']];
$('tabs').innerHTML = TABS.map(t => `<button role="tab" id="t-${t[0]}" aria-controls="p-${t[0]}">${t[1]}</button>`).join('');
function show(t) { tab = t; for (const [k] of TABS) { $('p-' + k).hidden = k !== t; $('t-' + k).setAttribute('aria-selected', k === t); } $('main').scrollTop = 0; if (t === 'ana') drawAna(); if (t === 'cmp') drawCmp(); if (t === 'fold' && !flying) setCam('look'); }
TABS.forEach(([k]) => $('t-' + k).onclick = () => show(k));

// ---------- 滑桿 ----------
function sliders(host, defs, obj, change) {
  $(host).innerHTML = defs.map(d => `<div class="ctl"><label for="i-${d[0]}">${d[1]}</label><input type="range" id="i-${d[0]}" min="${d[2]}" max="${d[3]}" step="${d[4]}"><output id="o-${d[0]}"></output></div>`).join('');
  defs.forEach(d => { const e = $('i-' + d[0]); let before; e.onpointerdown = e.onkeydown = () => { before = { ...obj() }; }; e.oninput = () => change({ [d[0]]: +e.value }); e.onchange = () => { if (before && host === 'ctl-fold') { undo.push(before); before = null; $('undo').disabled = false; } }; });
}
const syncS = (defs, o) => defs.forEach(d => { $('i-' + d[0]).value = o[d[0]]; $('o-' + d[0]).textContent = (Number.isInteger(d[4]) ? o[d[0]] : f1(o[d[0]])) + ' ' + d[5]; });
sliders('ctl-fold', FOLD, () => D, p => setDesign({ ...D, ...p }));
sliders('ctl-fly', FLY, () => L, p => { Object.assign(L, p); syncS(FLY, L); store.set('launch', L); });
const ARC = [['dist', '離路徑距離', 2, 12, 0.5, 'm'], ['along', '離出手點', 0, 12, 0.5, 'm']];
sliders('ctl-ar', ARC, () => AR, p => { Object.assign(AR, p); syncS(ARC, AR); });
$('presets').innerHTML = Object.entries(Aero.PRESETS).map(([k, p]) => `<button data-k="${k}">${p.name}</button>`).join('');
$('presets').onclick = e => { const k = e.target.dataset.k; if (k) { push(); step = 0; setDesign({ ...Aero.PRESETS[k] }); } };
const push = () => { undo.push({ ...D }); $('undo').disabled = false; };
$('undo').disabled = true; $('undo').onclick = () => { const d = undo.pop(); if (d) setDesign(d); $('undo').disabled = !undo.length; };
$('orient').onclick = () => { push(); setDesign({ ...D, W: D.L, L: D.W }); };
$('gsm').onchange = e => { push(); setDesign({ ...D, gsm: +e.target.value }); };
function setDesign(d) {
  try {
    if (d.L - d.roll * d.rollD - d.tip < 70) throw new Error('紙不夠長，請減少捲頭或鼻尖下摺');
    const m = Aero.build(d); M = m; D = d; $('folderr').textContent = '';
  } catch (e) { $('folderr').textContent = '這樣摺不出飛機：' + e.message + '。保留上一個設計。'; syncS(FOLD, D); return; }
  Z = Aero.analyse(M); store.set('design', D); syncS(FOLD, D); $('gsm').value = D.gsm; $('uncal').hidden = !D.cdScale;
  document.querySelectorAll('#presets button').forEach(b => b.setAttribute('aria-pressed', Aero.PRESETS[b.dataset.k].name === D.name));
  drawStep(); stopFlight(); makePlane(); if (tab === 'ana') drawAna();
  hud(`${f1(M.m * 1000)} g　翼展 ${f1(M.span * 100)} cm　` + (Z.trim ? `滑翔比 ${f1(Z.trim.LD)}` : Z.sm < 0.01 ? '重心太後，會翻' : '無法配平，會俯衝'));
}
const hud = t => { $('hud').textContent = t; };

// ---------- 摺紙步驟圖（同一個幾何引擎畫出） ----------
function drawStep() {
  const S = M.F.steps; step = clamp(step, 0, S.length - 1); const s = S[step];
  $('stepno').textContent = `步驟 ${step + 1} / ${S.length}`; $('steptx').textContent = s.text; $('s-prev').disabled = !step; $('s-next').disabled = step === S.length - 1;
  const W = D.W, H = D.L, y = v => H - v, pts = p => p.map(q => q[0].toFixed(1) + ',' + y(q[1]).toFixed(1)).join(' ');
  const box = s.layers.reduce((b, l) => { l.p.forEach(q => { b[0] = Math.max(b[0], Math.abs(q[0])); b[1] = Math.max(b[1], q[1]); }); return b; }, [0, 0]);
  $('stepsvg').setAttribute('viewBox', `${-W / 2 - 8} -8 ${W + 16} ${H + 16}`);
  $('stepsvg').innerHTML = `<defs><clipPath id="cp"><rect x="${-box[0]}" y="${y(box[1])}" width="${2 * box[0]}" height="${box[1]}"/></clipPath></defs>` +
    s.layers.map(l => `<polygon points="${pts(l.p)}" style="fill:${l.back ? '#a9d5f0' : '#ffffff'};stroke:#10324b;stroke-width:1.2;stroke-linejoin:round"/>`).join('') +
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
let ren, scene, cam, plane, trail, shadow, world, camMode = 'look', orbit = { a: 0.75, e: 0.5, r: 0.42 }, flying = null, arOn = false, dirty = true;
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
}
function makePlane() {
  if (!ren) return; while (plane.children.length) { const c = plane.children.pop(); c.geometry.dispose(); }
  const pos = [], col = [], edge = [], hinge = 0.15 * M.top, wh = new THREE.Color(0xffffff), bl = new THREE.Color(0x9fd0ee);
  M.pieces.forEach((pc, i) => {
    const cx = pc.p.reduce((a, q) => a + q[0], 0) / pc.p.length, wing = Math.abs(cx) > D.body, s = cx < 0 ? -1 : 1;
    const parts = wing ? [Aero.clip(pc.p, 0, hinge, 0, 1), Aero.clip(pc.p, 0, hinge, 0, -1)] : [pc.p];
    for (const p of parts) {
      if (p.length < 3) continue;
      const V = p.map(q => { const u = Math.abs(q[0]) < 1e-6 ? s * 1e-6 : q[0], r = Aero.place(D, M.S, u, q[1], M.gam); let y = r[1] + (wing ? i * 0.00012 : 0), z = r[2] + (wing ? 0 : s * (0.0006 + i * 0.00008)); if (wing && q[1] < hinge) y += (hinge - q[1]) / 1000 * Math.sin((D.elev + s * D.twist) * RAD); return [r[0] - M.cm[0], y - M.cm[1], z]; });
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
function stopFlight() { flying = null; R = null; if (ren) { trail.visible = false; plane.position.set(0, 1, 0); plane.quaternion.identity(); } dirty = true; }
function fly(remote) {
  const m = remote ? Aero.build(remote.d) : M, l = remote ? remote.l : { ...L };
  if (remote) { M = m; D = remote.d; Z = Aero.analyse(M); syncS(FOLD, D); $('gsm').value = D.gsm; $('uncal').hidden = !D.cdScale; document.querySelectorAll('#presets button').forEach(b => b.setAttribute('aria-pressed', false)); drawStep(); makePlane(); }
  R = Aero.fly(M, l); R.l = l; flying = { t0: performance.now(), done: false }; if (camMode === 'look') setCam('chase');
  if (ren) { const p = new Float32Array(R.tr.length * 3); R.tr.forEach((r, i) => p.set([r[1], r[2], r[3]], i * 3)); trail.geometry.dispose(); trail.geometry = new THREE.BufferGeometry(); trail.geometry.setAttribute('position', new THREE.BufferAttribute(p, 3)); trail.visible = true; }
  if (!remote) { sendLaunch(l); if (l.wind === 0) { best.d = Math.max(best.d || 0, R.dist); best.t = Math.max(best.t || 0, R.t); if (Math.hypot(R.dist - 8, R.side) < 0.5) best.ring = true; store.set('best', best); } }
}
function goals() { const g = [['飛過 10 m', (best.d || 0) >= 10, `最佳 ${f1(best.d || 0)} m`], ['滯空 3 秒', (best.t || 0) >= 3, `最佳 ${f1(best.t || 0)} s`], ['落進 8 m 紅圈', !!best.ring, '圈半徑 0.5 m，無風']]; $('goals').innerHTML = g.map(x => `<p><b>${x[1] ? '已達成' : '未達成'}</b>　${x[0]} <small>${x[2]}</small></p>`).join(''); }
$('launch').onclick = () => fly();
function auto(goal, b) { b.disabled = true; hud('計算中…'); setTimeout(() => { push(); const o = Aero.optimise(D, L, goal), a = D; setDesign({ ...o }); const ch = [['elev', '後緣', '°'], ['clip', '配重', ' g']].filter(k => a[k[0]] !== o[k[0]]).map(k => `${k[1]} ${f1(a[k[0]])} 改為 ${f1(o[k[0]])}${k[2]}`).join('，'); fly(); flying.note = ch || '目前設定已是附近最佳'; b.disabled = false; }, 30); }
$('opt-d').onclick = e => auto('dist', e.target); $('opt-t').onclick = e => auto('time', e.target);

function frame(now) {
  requestAnimationFrame(frame);
  let r = null;
  if (flying && R) {
    const t = Math.min(R.t, (now - flying.t0) / 1000), i = Math.min(R.tr.length - 1, Math.max(0, Math.round(t * 100))); r = R.tr[i];
    if (!flying.done) {
      hud(`${f1(t)} s　${f1(r[1])} m　高 ${f1(Math.max(0, r[2]))} m　${f1(r[8])} m/s`);
      if (t >= R.t) { flying.done = true; hud(`${f1(R.dist)} m，滯空 ${f1(R.t)} s${Math.abs(R.side) < 0.05 ? '' : `，偏${R.side < 0 ? '左' : '右'} ${f1(Math.abs(R.side))} m`}` + (flying.note ? '。' + flying.note : '')); goals(); }
      dirty = true;
      if (ren) { plane.position.set(r[1], Math.max(0.03, r[2]), r[3]); plane.quaternion.set(r[5], r[6], r[7], r[4]); trail.geometry.setDrawRange(0, i + 1); }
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

// ---------- 動作感測：甩動出手與 AR 定向 ----------
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let motion = { ok: false, on: false }, ori = null, rec = null, perm = null;
if (window.claude && claude.use) claude.use('permissions').then(p => { perm = p; }).catch(() => { });
addEventListener('devicemotion', e => {
  if (!e.accelerationIncludingGravity || e.accelerationIncludingGravity.x === null) return; motion.ok = true;
  if (!rec) return; const g = e.accelerationIncludingGravity, a = e.acceleration && e.acceleration.x !== null ? e.acceleration : null; if (!a) return;
  const s = ios ? -1 : 1, up = [g.x - a.x, g.y - a.y, g.z - a.z].map(x => x * s), n = Math.hypot(...up) || 1; // iOS 的正負號與 Android 相反
  rec.push({ t: e.timeStamp, a: [a.x * s, a.y * s, a.z * s], up: up.map(x => x / n) });
});
addEventListener('deviceorientation', e => { if (e.alpha !== null) ori = e; });
async function askMotion() { // 回傳 true 表示感測器可用
  if (motion.ok) return true;
  try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch (e) { }
  await new Promise(r => setTimeout(r, 700)); if (motion.ok) return true;
  try { if (perm && perm.request) await perm.request(['motion']); } catch (e) { }
  try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch (e) { }
  await new Promise(r => setTimeout(r, 900)); return motion.ok;
}
/* 由加速度紀錄求出手條件：沿手機長軸積分取峰值速度，仰角與滾轉取峰值瞬間的重力方向 */
function swingToLaunch(s) {
  if (s.length < 5) return null; let v = 0, vm = 0, at = 0;
  for (let i = 1; i < s.length; i++) { const dt = clamp((s[i].t - s[i - 1].t) / 1000, 0, 0.05); v += (s[i].a[1] + s[i - 1].a[1]) / 2 * dt; if (v < 0) v = 0; if (v > vm) { vm = v; at = i; } }
  const u = s[at].up; return { v: vm, el: Math.asin(clamp(u[1], -1, 1)) / RAD, bank: Math.atan2(-u[0], Math.abs(u[2])) / RAD };
}
window.AeroTest = { swingToLaunch };
const sw = $('swing'), sm = t => { $('swingmsg').textContent = t; };
sw.oncontextmenu = e => e.preventDefault();
sw.onpointerdown = async e => {
  e.preventDefault(); sw.setPointerCapture(e.pointerId);
  if (!motion.ok) { sm('正在要求動作感測權限…'); const ok = await askMotion(); sm(ok ? '感測器就緒。再按住一次，揮出，放開。' : '這裡讀不到動作感測器。請用手機的 Safari 或 Chrome 開啟本頁，或改用上方滑桿。'); return; }
  rec = []; sm('記錄中…往前揮，出手瞬間放開按鈕。');
};
sw.onpointerup = sw.onpointercancel = () => {
  if (!rec) return; const l = swingToLaunch(rec); rec = null;
  if (!l || l.v < 1.2) { sm('揮動太慢，沒有測到出手。再試一次。'); return; }
  L.v = clamp(Math.round(l.v * 10) / 10, 2, 14); L.el = clamp(Math.round(l.el), -20, 60); L.bank = clamp(Math.round(l.bank), -45, 45); syncS(FLY, L); store.set('launch', L);
  sm(`測得 ${f1(L.v)} m/s，仰角 ${L.el}°，滾轉 ${L.bank}°。`); fly();
};

// ---------- AR ----------
let role = 'obs', camLive = false, yaw0 = 0, stream = null;
const q1 = has3 ? new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2) : null;
function devQ() { const q = new THREE.Quaternion(), e = new THREE.Euler(ori.beta * RAD, ori.alpha * RAD, -ori.gamma * RAD, 'YXZ'), so = ((screen.orientation && screen.orientation.angle) || 0) * RAD; q.setFromEuler(e).multiply(q1).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -so)); return q; }
const want = () => role === 'obs' ? 0 : -Math.PI / 2; // 觀測者看 -z，投擲者看 +x
function align() { look = { yaw: 0, pitch: 0 }; if (ori && has3) { const d = new THREE.Vector3(0, 0, -1).applyQuaternion(devQ()); yaw0 = want() - Math.atan2(-d.x, -d.z); } }
function arPose(c) { const Y = new THREE.Vector3(0, 1, 0); if (ori) c.quaternion.setFromAxisAngle(Y, yaw0 + look.yaw).multiply(devQ()); else c.quaternion.setFromEuler(new THREE.Euler(look.pitch, want() + look.yaw, 0, 'YXZ')); }
async function startAR(r) {
  if (!ren) return; role = r; arOn = true; $('arx').hidden = false; $('cams').hidden = true; $('armsg').textContent = '開啟相機中…';
  const mp = askMotion();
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
const pickL = l => ({ v: l.v, el: l.el, bank: l.bank, h: l.h, wind: l.wind });
function sendLaunch(l) { if (room) { const { name, ...d } = D; room.emit('launch', { d, l: pickL(l) }).catch(e => { if (e && e.code === 'not_permitted') roomMsg('你可以看到對方出手，但目前權限不能送出。請頁面擁有者把你的權限改成「協作者」。'); }); } }
// 外來的設計與出手條件一律當成不可信資料：只收已知欄位且在範圍內的數字
function replay(x, note) {
  const { d, l } = x || {}; if (!okDesign(d) || !l || !okNum(l, FLY)) return false;
  const pick = (o, k) => Object.fromEntries(k.filter(n => o[n] !== undefined).map(n => [n, +o[n]]));
  const nd = pick(d, DK), nl = pick(l, FLY.map(n => n[0]));
  try { if (nd.L - nd.roll * nd.rollD - nd.tip < 70) return false; Aero.build(nd); } catch (e) { return false; }
  push(); fly({ d: nd, l: nl }); flying.note = note; return true;
}
// ---------- 飛行碼：不需要連線的備援 ----------
const DK = ['W', 'L', 'gsm', 'cdScale', 'elevBias', ...FOLD.map(x => x[0])];
const enc = (d, l) => 'AP1-' + btoa([...DK.map(k => d[k] ?? ''), ...FLY.map(k => l[k[0]])].join(',')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function dec(s) {
  const m = /AP1-([\w-]{10,400})/.exec(s); if (!m) return null;
  try { const v = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')).split(','); if (v.length !== DK.length + FLY.length) return null; const n = v.map(x => x === '' ? undefined : Number(x)), d = {}, l = {}; DK.forEach((k, i) => { if (n[i] !== undefined) d[k] = n[i]; }); FLY.forEach((k, i) => { l[k[0]] = n[DK.length + i]; }); return { d, l }; } catch (e) { return null; }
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

// ---------- 啟動 ----------
if (has3) init3(); syncS(FLY, L); syncS(ARC, AR); setDesign(D); goals(); show('fold'); if (!ren) hud('這個裝置無法顯示 3D，其他功能仍可使用');
new ResizeObserver(() => { if (tab === 'ana') drawAna(); if (tab === 'cmp') drawCmp(); }).observe($('main'));
requestAnimationFrame(frame); connect();
}
