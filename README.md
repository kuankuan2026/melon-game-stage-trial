# 植日生｜今天來種瓜・三關試玩

植日生的手機小遊戲「今天來種瓜」三關試玩（幼苗期、抽藤期、授粉期），採用純 HTML／CSS／JavaScript 製作，無需建置步驟。

## 怎麼開

- **開始試玩**：直接用瀏覽器開啟根目錄的 `index.html`（網址加上 `?debug=1` 可開啟除錯面板與季節切換）。
- **美術樣板**：直接用瀏覽器開啟根目錄的 `art-test.html`，可檢視吉祥物、角色、植株狀態、頭目與品牌色票。

## 檔案地圖

| 檔案 | 說明 |
|---|---|
| `index.html` | 遊戲入口頁，載入 `style.css` 與所有遊戲腳本。 |
| `gameData.js` | 遊戲靜態資料與規則數值（`StageData`），含品種、季節配對、三關關卡與工作項目、肥料配方與 Boss 設定。 |
| `game.js` | 遊戲主流程與狀態機，負責畫面渲染、關卡推進、肥料生成與判定、分數結算、緊急補救、Boss 戰流程、`localStorage` 存讀檔與 debug 面板。 |
| `mini.js` | 田間工作、Boss 戰與鄰田打工（`M-1`、`M-2`、`M-6`～`M-11`）的互動小遊戲模組（`StageMini`）。 |
| `plant.js` | 畫面繪製與元件組裝模組（`StageArt`），負責拼裝點陣植株、繪製角色與頭目（蝸牛大王為點陣，徒長藤魔與落花風妖目前為 SVG），以及掛載 Canvas 與進度條刻度。 |
| `plants.js` | 植株點陣圖資料與繪製函式（`drawPlantSprite`），包含五種葉片狀態、嫩葉、瓜藤段落、摘心前後藤頂、咬痕／病斑葉、斷枝、空穴、雌花與小瓜。 |
| `snail.js` | 幼苗期 Boss「蝸牛大王」（`B-1`）的 56×56 點陣圖（登場／戰鬥、倒下、逃走三姿勢）與繪製函式（`drawSnail`）。 |
| `mascots.js` | 四位吉祥物（瓜吉、歡茄、蒜淘、櫛客）的點陣圖資料與繪製函式（`drawMascot`）。 |
| `guanguan.js` | 小教室講解員「農夫冠冠」的 44×56 點陣圖資料與繪製函式（`drawGuanguan`）。 |
| `boss.js` | 最終大魔王「終焉農夫・筋肉魔導冠皇GG改」一、二階段的 56×64 點陣圖資料與繪製函式（`drawBossGG`）。 |
| `style.css` | 遊戲本體樣式表，載入點陣字型並定義手機版排版、按鈕、進度條、植株捲動框與 Boss 動畫。 |
| `art-test.html`／`art-test.css` | 點陣風美術樣板頁與專用樣式表，集中展示吉祥物（2 倍／3 倍）、農夫冠冠、冠皇 GG 改、UI 元件、五種植株狀態、蝸牛大王三姿勢與品牌色票。 |
| `art-font.woff2` | 遊戲與樣板頁使用的點陣字型（俐方體 11 號衍生字型，對應 `Zhirisheng Pixel`）。 |
| `art-font-OFL.txt` | `art-font.woff2` 的 SIL Open Font License 1.1 字型授權文件。 |

## 美術說明

- 遊戲點陣圖皆以字串陣列形式寫在程式內（`mascots.js`、`guanguan.js`、`boss.js`、`snail.js`、`plants.js`）：每個字元代表一格像素，「`.`」是透明，其他字元對照各檔的 `*_PALETTE` 色盤表，並以 `<canvas>` 搭配 CSS `image-rendering: pixelated` 繪製。
- 四位吉祥物（**瓜吉、歡茄、蒜淘、櫛客**）是整個專案的風格基準。
- 對話框立繪不轉點陣，採用高解析手繪質感插畫（目前範例在 `assets/portraits/snail_king.png`，尚未接進遊戲）。

## 其他資料夾

- `docs/`：專案文件，包含任務清單（`TASKS.md`）與美術流程（`ART_PIPELINE.md`）。
- `tools/`：點陣轉換工具（`pixelate.py`）。
- `art-src/`：美術原圖與轉換設定檔（`sprite.json`）。
- `art-out/`：轉換工具輸出的點陣預覽圖、動畫 GIF 與遊戲用 JS 點陣檔。
- `assets/`：高解析插畫資產（目前含對話框立繪 `assets/portraits/snail_king.png`）。
- `archive/root-before-art/`：安裝點陣美術前的舊版根目錄檔案，僅供留存，不再維護。
- `.github/workflows/`：GitHub Actions 工作流程（`pixelate.yml`）。

## 開發規則

- **任務清單**：統一維護於 [`docs/TASKS.md`](docs/TASKS.md)。
- **美術流程**：原圖繪製、轉點陣與立繪規範詳見 [`docs/ART_PIPELINE.md`](docs/ART_PIPELINE.md)。
- **分支規則**：Antigravity 每個任務從最新 `main` 開獨立分支 `ag/<任務編號>`（例如 `ag/T03-readme`），同一個檔案不同時由兩邊修改。
- **自動轉點陣**：在非 `main` 分支更新 `art-src/` 並推送後，由 GitHub Actions（`.github/workflows/pixelate.yml`）自動執行轉點陣並將 `art-out/` commit 回該分支。
- **審查與合併**：所有變更開 Pull Request 到 `main`，由 Claude Code 審查合併。

## 怎麼跑測試
- 單元測試：在 repo 根目錄執行 `node --test`。
- 瀏覽器測試（需 Python 3）：`npm ci && npx playwright install chromium && npm run test:e2e`。
