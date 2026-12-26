# Aero Paper

紙飛機設計、分析與 6DOF 飛試模擬工具。給家長帶孩子用工程方法改良紙飛機。

遊玩：https://kevn1212.github.io/aero-paper/

- 三種設計方式：現成機型、日韓美英德俄法七國摺法、自訂設計（選紙、摺紙、機翼、調整、檢查五步 SOP）
- 看步驟圖、重心與氣動力
- 用滑桿或甩動手機出手，看 3D 6DOF 軌跡
- 用側拍影片描點，比對真實與模擬
- 兩支手機以 6 位數配對碼連線，並可開相機 AR

## 檔案

- `index.html`：完整遊戲，單一檔案，可直接開啟或部署
- `src/`：原始碼（版型 `page.html`、物理 `aero.js`、各國摺法 `nations.js`、介面 `app.js`、連線 `net.js`）
- `vendor/`：第三方元件
- `tools/build.py`：把上述檔案合併成 `index.html`，改完 `src/` 後執行 `python3 tools/build.py`
- `test/aero.test.js`：物理核心檢查，執行 `node test/aero.test.js`

## 限制

氣動力係數來自簡化模型，尚未用實飛校正。相機與動作感測需要 https。配對使用 PeerJS 公共伺服器。

## 各國摺法來源

步驟依下列公開教學重新整理；來源沒寫的尺寸由本專案估計，遊戲內有逐款標示。

- 日本：折り紙ヒコーキ（飛行時間向き），[福岡縣政府](https://www.pref.fukuoka.lg.jp/uploaded/attachment/194403.pdf)
- 韓國：배꼽 종이비행기，[육아크루](https://www.yugacrew.com/crewletter/paper-airplane-folding-guide)
- 美國：Suzanne（John Collins），[Make: 雜誌](https://makezine.com/projects/worlds-best-paper-airplane/)
- 英國：Arrow，[RAF Museum](https://assets.rafmuseum.org.uk/app/uploads/2026/04/20142029/Paper-Planes-Rebranded.pdf)
- 德國：Papierflieger mit umgeklappter Spitze，[Lehrerfortbildung Baden-Württemberg](https://www.lehrerfortbildung-bw.de/st_digital/medienwerkstatt/fortbildungen/lern2/2_werk/3_mmtext/anleitung_papierflieger.pdf)
- 俄國：«Охотник»，[Код Дурова](https://kod.ru/kak-sdelat-samolet-iz-bumagi)
- 法國：Planeur « Bulldog »，[Archzine](https://archzine.fr/lifestyle/loisirs/idees-comment-faire-des-avions-en-papier/)

## 開發者

Developer: lkw

## 第三方元件

three.js r128（MIT，Copyright 2010-2021 Three.js Authors）、PeerJS 1.5.4（MIT，Copyright 2015 Michelle Bu and Eric Zhang）。
