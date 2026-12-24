# Aero Paper

紙飛機設計、分析與 6DOF 飛試模擬工具。給家長帶孩子用工程方法改良紙飛機。

遊玩：https://kevn1212.github.io/aero-paper/

- 調整摺法，看步驟圖、重心與氣動力
- 用滑桿或甩動手機出手，看 3D 6DOF 軌跡
- 用側拍影片描點，比對真實與模擬
- 兩支手機以 6 位數配對碼連線，並可開相機 AR

## 檔案

- `index.html`：完整遊戲，單一檔案，可直接開啟或部署
- `src/`：主要程式的原始碼（物理核心 `aero.js`、介面 `app.js`、連線 `net.js`），已內嵌在 `index.html`；修改 `src/` 不會自動更新 `index.html`
- `test/aero.test.js`：物理核心檢查，執行 `node test/aero.test.js`

## 限制

氣動力係數來自簡化模型，尚未用實飛校正。相機與動作感測需要 https。配對使用 PeerJS 公共伺服器。

## 第三方元件

three.js r128（MIT，Copyright 2010-2021 Three.js Authors）、PeerJS 1.5.4（MIT，Copyright 2015 Michelle Bu and Eric Zhang）。
