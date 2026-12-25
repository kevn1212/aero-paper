/* 各國摺法：依各國語言的公開教學整理。來源沒寫的尺寸（多半是機翼與後緣）由模擬挑選，est 列出這些項目。 */
(function (root) {
  const C = (T, W = 105) => ({ a: [0, T], b: [W, T - W], m: [W, T], s: 1 });          // 上緣兩角對齊中線（45°）
  const H = (v, up) => ({ a: [-100, v], b: [100, v], m: [0, v + (up ? -1 : 1)], s: 1 }); // 水平摺線；up = 下方往上摺
  const ray = (T, deg) => { const r = deg * Math.PI / 180; return { a: [0, T], b: [100 * Math.sin(r), T - 100 * Math.cos(r)], m: [100, T], s: 1 }; };
  const t = (f, text, o) => ({ ...f, text, ...o });
  const base = { W: 210, L: 297, gsm: 80, body: 20, winglet: 0, gamma: 10, elev: 4, twist: 0, clip: 0 };
  const T_JP = 177, S = Math.tan(Math.PI / 8);
  root.NATIONS = [
    { id: 'jp', country: '日本', name: '滯空型折紙飛機', orig: '折り紙ヒコーキ（飛行時間向き）', src: '福岡縣政府', url: 'https://www.pref.fukuoka.lg.jp/uploaded/attachment/194403.pdf',
      est: '鼻部下摺位置取 15 mm 間距；機身高度、小翼尺寸與後緣角度',
      d: { ...base, body: 30, winglet: 10, elev: 2, folds: [
        t(C(297), '左右上角往中線摺成三角形。'),
        t(H(T_JP), '三角形往下摺，摺線與三角形底邊留約 1.5 cm。'),
        t(ray(T_JP, 67.5), '先壓出 45° 摺痕，再把上緣對齊摺痕，往內摺一條窄邊。'),
        t(ray(T_JP, 45), '沿剛才的 45° 摺痕再往內摺一次，前緣變厚。'),
        t(H(T_JP - 105, 1), '把露出的小三角往上摺，壓住前面的摺邊。', { on: 1 })] } },
    { id: 'kr', country: '韓國', name: '肚臍飛機', orig: '배꼽 종이비행기', src: '육아크루', url: 'https://www.yugacrew.com/crewletter/paper-airplane-folding-guide',
      est: '機翼改成與中線平行；機身高度、上反角、後緣，並加了 10 mm 小翼',
      d: { ...base, body: 30, winglet: 10, elev: 1, folds: [
        t(C(297), '左右上角往中線摺成三角形。'),
        t(H(163.5), '尖端往下摺，停在離下緣 3 cm 的地方。'),
        t(C(163.5), '新的左右上角再往中線摺，小三角會從下面露出約 3 cm。'),
        t(H(58.5, 1), '露出的小三角往上摺，壓住兩側，這就是「肚臍」。', { on: 1 })] } },
    { id: 'us', country: '美國', name: 'Suzanne 滑翔機', orig: 'Suzanne（John Collins）', src: 'Make: 雜誌', url: 'https://makezine.com/projects/worlds-best-paper-airplane/',
      est: '機翼改成與中線平行；沒有模擬原設計的膠帶與兩段上反角；並加了 10 mm 小翼',
      d: { ...base, body: 20, winglet: 10, elev: 1, gsm: 100, folds: [
        t({ a: [105, 87], b: [105 - 210 * S, 297], m: [105, 297], s: 1 }, '先壓出兩條對角摺痕，再把左右長邊各自對齊對角摺痕往內摺。'),
        t(H(192), '通過兩條摺痕的交點，把上半部往下摺。'),
        t(C(192), '沿原本的對角摺痕，把左右上角摺到中線。')] } },
    { id: 'uk', country: '英國', name: '箭型機', orig: 'Arrow', src: 'RAF Museum', url: 'https://assets.rafmuseum.org.uk/app/uploads/2026/04/20142029/Paper-Planes-Rebranded.pdf',
      est: '原圖靠印好的摺線，這裡取對齊中線；機身高度、後緣，並加了 10 mm 小翼',
      d: { ...base, body: 30, winglet: 10, elev: 3, folds: [t(C(297), '左右上角往中線摺。'), t(ray(297, 22.5), '兩側斜邊再往中線摺一次，形成細長機頭。')] } },
    { id: 'de', country: '德國', name: '摺鼻飛機', orig: 'Papierflieger mit umgeklappter Spitze', src: 'Lehrerfortbildung Baden-Württemberg', url: 'https://www.lehrerfortbildung-bw.de/st_digital/medienwerkstatt/fortbildungen/lern2/2_werk/3_mmtext/anleitung_papierflieger.pdf',
      est: '尖端下摺長度；機身高度、後緣，並加了 10 mm 小翼',
      d: { ...base, body: 30, winglet: 10, elev: 1, folds: [t(C(297), '左右上角往中線摺。'), t(ray(297, 22.5), '新形成的兩個斜邊再往中線摺。'), t(H(207), '尖端沿中線往下翻摺。')] } },
    { id: 'ru', country: '俄國', name: '獵人', orig: '«Охотник»', src: 'Код Дурова', url: 'https://kod.ru/kak-sdelat-samolet-iz-bumagi',
      est: '機身高度、上反角與後緣',
      d: { ...base, body: 30, winglet: 10, elev: 1, folds: [
        t(H(237), '上緣往下摺 6 cm。'), t(H(207), '這條紙帶對半再摺。'), t(H(192), '再對半摺一次，形成厚重的前緣。'),
        t(C(192), '翻面，左右上角往中線摺成屋頂形。', { k: 1 })] } },
    { id: 'fr', country: '法國', name: '鬥牛犬滑翔機', orig: 'Planeur « Bulldog »', src: 'Archzine', url: 'https://archzine.fr/lifestyle/loisirs/idees-comment-faire-des-avions-en-papier/',
      est: '來源的 5 cm 位置寫得不清楚，這裡當作尖端離下緣的距離；機身高度、後緣，並加了 10 mm 小翼',
      d: { ...base, body: 30, winglet: 10, elev: 1, folds: [
        t(C(297), '左右上角往中線摺。'), t(H(173.5), '尖端往下摺，停在離下緣 5 cm 的地方，形成短鼻。'),
        t(C(173.5), '左右上角再往中線摺，鼻部變厚。'), t(H(68.5, 1), '露出的小尖角往上摺，把前面的摺邊鎖住。', { on: 1 })] } }
  ];
  if (typeof module !== 'undefined') module.exports = root.NATIONS;
})(typeof window !== 'undefined' ? window : globalThis);
