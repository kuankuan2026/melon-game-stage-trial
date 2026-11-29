# 美術流程：原圖 → 點陣

> 2026-11-29 與冠冠確認的流程（A01）。風格細節（尺寸、色盤）正式版待 A00 規範確認。

## 流程
1. **原圖（Gemini）**：照吉祥物風格畫——圓滾、粗黑外框、平塗、白底，不要點陣風、不要漸層光影。先出 3 種設計給冠冠挑。
2. **動作分格（Gemini）**：同一張圖橫排 4 格，只有要動的地方不同。
3. **放進 repo**：原圖放 `art-src/<任務編號>_<角色>/`，並寫一份 `sprite.json`（參考 `art-src/A12_snail/sprite.json`）。
4. **轉點陣**：在分支上推送 `art-src/` 的變更後，GitHub Actions（`.github/workflows/pixelate.yml`）會自動跑轉換並把 `art-out/` commit 回分支，不吃 AI 額度。手動跑是 `python3 tools/pixelate.py art-src/<資料夾>/sprite.json`，結果在 `art-out/<name>/`：
   - `preview.png`：所有姿勢 6 倍預覽，審查看這張
   - `<動畫>.gif`：動畫預覽
   - `<name>.js`：遊戲用字串點陣
   - `<動畫>_raw<n>.png`：分格原始轉換結果，用來找 patches 座標
5. **手修**：眼睛高光這類小地方寫進 `sprite.json` 的 `touchups`，重跑不會消失。
6. **審查合併**：Claude Code 看 preview 與 gif，沒問題才合併；換進遊戲是 A20。

對話框立繪不轉點陣，用 ChatGPT 定稿的高解析插畫（冠冠 11/29 決定）。

## sprite.json 欄位
| 欄位 | 說明 |
|---|---|
| `name` / `js_name` | 輸出資料夾名、JS 變數名 |
| `width` | 第一個姿勢的寬度（格），其他姿勢用同一個縮放比例 |
| `outline` | 黑色佔一格多少比例就算黑框，細線斷掉就調低（預設 0.12） |
| `poses` | 單張姿勢：`{"名稱": {"src": "檔名", "flip": false}}` |
| `animations` | 分格動畫：`strip` 分格圖、`frames` 格數、`base` 當底的格、`patches` 從其他格借的區塊（`rows`、`cols` 是點陣座標，`as` 是新格名稱）、`bob` 自動產生上下移 1 格的 `down`／`up`、`sequence` 播放順序與毫秒 |
| `touchups` | 手修：`{"姿勢或動畫格名": [[x, y, "色盤字元"]]}` |

## 需要的環境
Python 3 與 `pip install pillow numpy`。

## 為什麼這樣做
- 直接叫 AI 畫點陣：格子不規則、色彩亂，效果差。
- 精細原圖直接縮：漸層與細紋會糊成一團。
- 粗框平塗原圖 + 固定規則轉換：結果一致，誰跑都一樣，由 GitHub Actions 自動跑，不吃 AI 額度；寫設定檔交給 Antigravity。
- AI 畫的分格每格會有小差異，所以動畫以一格為底、只借要動的區塊，避免閃爍。
