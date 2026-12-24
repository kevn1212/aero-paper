/* 單檔版連線：PeerJS 配對，WebRTC 直連。只有按下「建立」或「加入」才會連到配對伺服器。 */
{
  const $ = i => document.getElementById(i), H = {}, conns = new Set(); let peer = null, host = false, peersCb = null;
  const say = t => { $('roomst').textContent = t; };
  const tell = () => { if (peersCb) peersCb({ peers: [...conns].map(() => ({ sameTab: false, kind: 'viewer' })) }); };
  const room = {
    async emit(topic, data) { for (const c of conns) if (c.open) c.send({ topic, data }); },
    on(topic, fn) { H[topic] = fn; }, onPeers(fn) { peersCb = fn; }
  };
  window.claude = { use: async n => n === 'room' ? room : null };
  function wire(c) {
    c.on('open', () => { conns.add(c); tell(); });
    c.on('data', m => { if (!m || typeof m !== 'object' || typeof m.topic !== 'string') return; if (Object.hasOwn(H, m.topic)) H[m.topic]({ sameTab: false, data: m.data }); if (host) for (const o of conns) if (o !== c && o.open) o.send(m); });
    const bye = () => { if (conns.delete(c)) { tell(); if (!conns.size) say(host ? `對方已離線。房間 ${code} 還開著。` : '連線已中斷，請重新加入。'); } };
    c.on('close', bye); c.on('error', bye);
  }
  let code = '';
  const ERR = { 'peer-unavailable': '找不到這個配對碼，請確認對方的房間還開著。', 'unavailable-id': '這個配對碼剛好有人使用，請再建立一次。', 'browser-incompatible': '這個瀏覽器不支援直接連線。' };
  function open(id) {
    if (typeof Peer === 'undefined') { say('連線元件沒有載入。'); return null; }
    conns.clear(); if (peer) peer.destroy(); const p = peer = id ? new Peer(id, window.AERO_PEER || {}) : new Peer(window.AERO_PEER || {});
    p.on('error', e => { if (p === peer) say(ERR[e.type] || '連不上配對伺服器，請檢查網路，或改用下方的飛行碼。'); }); return p;
  }
  $('net-host').onclick = () => { host = true; code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000); say('建立中…'); const p = open('aeropaper-' + code); if (!p) return; p.on('open', () => { $('net-code').value = code; say(`配對碼 ${code}。請另一支手機輸入後按「加入」。`); }); p.on('connection', wire); };
  $('net-join').onclick = () => { const c = $('net-code').value.replace(/\D/g, ''); if (c.length !== 6) { say('請輸入 6 位數配對碼。'); return; } host = false; code = c; say('加入中…'); const p = open(); if (!p) return; p.on('open', () => wire(p.connect('aeropaper-' + c, { reliable: true }))); setTimeout(() => { if (p === peer && !conns.size && $('roomst').textContent === '加入中…') say('連不上對方。有些行動網路會擋直接連線，請換網路或改用飛行碼。'); }, 15000); };
}
