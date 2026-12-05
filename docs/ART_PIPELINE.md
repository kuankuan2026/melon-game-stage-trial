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
| `clips` | 影片動畫（T60）：`{"動作": {"from": "姿勢", "template": "attack/hurt/defeat/idle…", "facing": "left", "subject": "英文角色描述", "motion": "英文動作描述", "count": 4, "ms": 120, "loop": "oneshot/cycle"}}`。影片放 `clips/<動作>.mp4`；有影片就取代同名的分格動畫 |

## 影片動畫（T60，agent-sprite-forge）
AI 分格每格長得不一樣（蝸牛大王 A12c 就是這樣），所以攻擊、打倒、逃走這類大動作改用影片讀回：
1. `sprite.json` 加 `clips`。推上分支後，Actions 會在 `art-out/<name>/veo/<動作>/` 產生 Veo 素材包（`input.png`、`prompt.txt`、`說明.txt`）。
2. 冠冠照 `說明.txt`：Gemini 選 Veo、上傳 `input.png`、貼 `prompt.txt`，影片要 16:9 橫的。一支動作吃一次 Veo 額度。
3. 影片改名 `<動作>.mp4` 放進 `art-src/<資料夾>/clips/`，推上分支。Actions 用 [agent-sprite-forge](https://github.com/0x0funky/agent-sprite-forge)（MIT，固定版本見 `tools/asf/VERSION`）把每格影片讀回**原本姿勢圖的格子與色盤**，挑出 `count` 格，寫進 `<name>.js`。
4. 審查看 `art-out/<name>/<動作>.gif`、`veo/<動作>/挑出的格.png`、`影片全部格.png`。挑得不好可以在 `clips` 加 `"pick": [影片格號…]` 指定。

ASF 本體不放進 repo：`tools/asf/fetch.sh` 下載固定版本到 `tools/asf/cache/`（已 gitignore）。ASF 也有「生圖」功能（API 金鑰或本機 Codex/Antigravity/Grok），我們目前只用它的「讀回」工具，不吃 Claude 額度。

## 需要的環境
Python 3 與 `pip install pillow numpy`。用到 `clips` 另外要 ffmpeg 與 git（`scipy` 可選，裝了比較快）。

## 為什麼這樣做
- 直接叫 AI 畫點陣：格子不規則、色彩亂，效果差。
- 精細原圖直接縮：漸層與細紋會糊成一團。
- 粗框平塗原圖 + 固定規則轉換：結果一致，誰跑都一樣，由 GitHub Actions 自動跑，不吃 AI 額度；寫設定檔交給 Antigravity。
- AI 畫的分格每格會有小差異，所以動畫以一格為底、只借要動的區塊，避免閃爍。

## 對話框立繪（冠冠 2026-11-29 定案：B 手繪質感）
- 由 ChatGPT 出高解析插畫，不轉點陣。範例：`art-src/A12_snail/portrait_src.png`（原檔）→ `assets/portraits/snail_king.png`（512×512、透明背景、角色本體補成不透明）。
- 畫風固定：有紋理的水彩紙上，色鉛筆加淡水彩；外框用深咖啡色色鉛筆線、粗細有變化；看得到筆觸與一點紙紋；眼睛、王冠用留白當高光；腮紅用水彩暈開。
- 構圖固定：半身特寫、身體轉向左前方、臉佔畫面上半部；在對話框裡貼齊畫面右側，下緣藏在對話框後面。
- 禁止：光暈、閃光粒子、景深模糊、3D 渲染、過度乾淨的數位感；不模仿任何現有角色或畫家，提示裡不寫畫家或作品名。
- 派工單範本：照 A12b 第三版（`手繪質感`）的寫法，只換角色設定。

## 接進遊戲（A20）

- `<名稱>.js` 會輸出三個全域變數：`<JS名>`（每格點陣）、`<JS名>_PALETTE`、`<JS名>_ANIMS`（動畫播放順序 `[[格名, 毫秒], ...]`）。
- 在 `index.html` 載入 `art-out/<名稱>/<名稱>.js`，再由 `plant.js` 的 `sprite(表名, 格名或動畫名, 是否動畫)` 產生 canvas；`StageArt.mount` 會自動畫出並播放循環動畫，`StageArt.react(canvas, '動畫名')` 播一次後回到循環。
- 放大倍率：一般 3 倍、戰鬥小頭像 2 倍（整數倍，保持點陣清楚）。系統開啟「減少動態效果」時只顯示第一格。
- 對話框立繪：`assets/portraits/<名稱>.webp`（由 PNG 縮到 450 px 轉 WebP，手機載入較快），在 `game.js` 的 `PORTRAITS` 登記頭目編號。
