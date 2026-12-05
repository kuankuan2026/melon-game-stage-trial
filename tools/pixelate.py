#!/usr/bin/env python3
"""原圖 → 點陣圖轉換工具（TASKS.md A01）

用法：
    python3 tools/pixelate.py art-src/A12_snail/sprite.json

讀取角色資料夾裡的 sprite.json，把原圖轉成固定色盤的點陣圖，輸出到 art-out/<name>/：
    <pose>.png          1 倍點陣圖（透明背景）
    <anim>_<n>.png      動畫各格
    preview.png         6 倍預覽（全部姿勢與動畫格）
    <anim>.gif          動畫預覽
    <name>.js           遊戲用字串點陣（格式同 mascots.js：「.」透明，其他字元對照 PALETTE）

轉換規則（品質靠這些規則固定下來，誰跑結果都一樣）：
1. 每個原圖像素先對到最接近的色盤顏色（不混色、不抖色）。
2. 從圖片四邊往內連通的白色當作背景（透明）。
3. 縮小時每一格取「出現最多的顏色」；黑色只要佔該格 outline 比例以上就算黑框，細線才不會斷。
4. 最後沿著外輪廓補一圈 1 格黑框。
5. 同一隻角色的所有姿勢用同一個縮放比例（以第一個姿勢的寬度為準），大小才會一致。
6. 手修寫在 sprite.json 的 touchups（逐格指定顏色），重跑也不會不見。
7. 分格動畫：以 base 那格為底，只從其他格借指定區塊（例如眨眼），呼吸用整隻上下移 1 格，避免 AI 每格長得不一樣造成閃爍。

只需要 Pillow 與 numpy。
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

# 字元對照沿用 mascots.js 的 MASCOT_PALETTE，另加 Y（暗金）、e（水滴淡藍）
PALETTE = {
    "k": "#1A1A1A", "G": "#3D9257", "g": "#A8D175", "n": "#DDECB3",
    "y": "#FAC93C", "s": "#F5F2A3", "r": "#EA5A5A", "c": "#FFF4CC",
    "b": "#D96E68", "w": "#FFFFFF", "l": "#9FD984", "Y": "#C9B458",
    "e": "#C9E4F5",
}
KEYS = list(PALETTE)
RGB = np.array([[int(v[i:i + 2], 16) for i in (1, 3, 5)] for v in PALETTE.values()], dtype=np.int32)
BLACK = KEYS.index("k")
WHITE = KEYS.index("w")
CLEAR = -1
PREVIEW_SCALE = 6
PREVIEW_BG = (221, 236, 179, 255)


def to_index(img):
    """每個像素對到最接近的色盤索引。"""
    a = np.asarray(img.convert("RGB"), dtype=np.int32)
    d = ((a[:, :, None, :] - RGB[None, None, :, :]) ** 2).sum(-1)
    return d.argmin(-1)


def mark_background(idx):
    """從四邊連通的白色 → CLEAR。"""
    h, w = idx.shape
    out = idx.copy()
    seen = np.zeros_like(idx, dtype=bool)
    stack = [(x, 0) for x in range(w)] + [(x, h - 1) for x in range(w)]
    stack += [(0, y) for y in range(h)] + [(w - 1, y) for y in range(h)]
    while stack:
        x, y = stack.pop()
        if 0 <= x < w and 0 <= y < h and not seen[y, x] and idx[y, x] == WHITE:
            seen[y, x] = True
            out[y, x] = CLEAR
            stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    return out


def from_rgba(img):
    """ASF 讀回的 1 倍圖 → 色盤索引（透明 → CLEAR）。顏色本來就取自姿勢圖，對色盤是一對一。"""
    idx = to_index(img)
    idx[np.asarray(img)[:, :, 3] < 128] = CLEAR
    return idx


def bbox(idx):
    ys, xs = np.where(idx != CLEAR)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def downsample(idx, cell, outline):
    """以 cell 個原圖像素為 1 格，取眾數；黑色達 outline 比例即為黑。"""
    h, w = idx.shape
    W, H = max(1, round(w / cell)), max(1, round(h / cell))
    grid = np.full((H, W), CLEAR, dtype=np.int32)
    for Y in range(H):
        y0, y1 = int(Y * h / H), max(int((Y + 1) * h / H), int(Y * h / H) + 1)
        for X in range(W):
            x0, x1 = int(X * w / W), max(int((X + 1) * w / W), int(X * w / W) + 1)
            block = idx[y0:y1, x0:x1].ravel()
            if (block == BLACK).mean() >= outline:
                grid[Y, X] = BLACK
                continue
            vals, counts = np.unique(block, return_counts=True)
            grid[Y, X] = vals[counts.argmax()]
    return grid


def add_outline(grid):
    """外輪廓補 1 格黑框。"""
    out = grid.copy()
    H, W = grid.shape
    for Y in range(H):
        for X in range(W):
            if grid[Y, X] in (CLEAR, BLACK):
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                x2, y2 = X + dx, Y + dy
                if not (0 <= x2 < W and 0 <= y2 < H) or grid[y2, x2] == CLEAR:
                    out[Y, X] = BLACK
                    break
    return out


def trim(grid):
    ys, xs = np.where(grid != CLEAR)
    return grid[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def convert(src_idx, cell, outline):
    return add_outline(downsample(src_idx, cell, outline))


def split_strip(idx, frames):
    """依空白欄把橫排分格切開，每格以底部中心對齊到同一個框。"""
    filled = (idx != CLEAR).any(0)
    segs, start = [], None
    for x, v in enumerate(list(filled) + [False]):
        if v and start is None:
            start = x
        elif not v and start is not None:
            if x - start > idx.shape[1] * 0.03:
                segs.append((start, x))
            start = None
    if len(segs) != frames:
        sys.exit(f"分格數量不對：找到 {len(segs)} 格，sprite.json 寫 {frames} 格")
    boxes = []
    for s, e in segs:
        rows = np.where((idx[:, s:e] != CLEAR).any(1))[0]
        boxes.append((s, e, rows[0], rows[-1] + 1))
    half = max(e - s for s, e, _, _ in boxes) // 2 + 4
    tall = max(b - t for _, _, t, b in boxes) + 8
    out = []
    for s, e, t, b in boxes:
        cx = (s + e) // 2
        frame = np.full((tall, half * 2), CLEAR, dtype=np.int32)
        x0, y0 = cx - half, b - tall + 4
        sx0, sy0 = max(x0, 0), max(y0, 0)
        sx1, sy1 = min(cx + half, idx.shape[1]), min(b + 4, idx.shape[0])
        frame[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = idx[sy0:sy1, sx0:sx1]
        out.append(frame)
    return out


def bob(grid, dy, cut):
    """cut 以上（身體）整塊上下移 dy 格，cut 以下（貼地的部分）不動。"""
    out = grid.copy()
    upper = grid[:cut].copy()
    out[:cut] = CLEAR
    if dy > 0:
        out[dy:cut + dy] = np.where(upper != CLEAR, upper, out[dy:cut + dy])
    else:
        out[:cut + dy] = upper[-dy:]
        out[cut + dy:cut] = upper[cut + dy:cut]  # 往上移後補回接地那幾列，避免出現空隙
    return out


def to_image(grid, scale=1, bg=None):
    H, W = grid.shape
    rgba = np.zeros((H, W, 4), dtype=np.uint8)
    mask = grid != CLEAR
    rgba[mask, :3] = RGB[grid[mask]]
    rgba[mask, 3] = 255
    img = Image.fromarray(rgba, "RGBA")
    if scale != 1:
        img = img.resize((W * scale, H * scale), Image.NEAREST)
    if bg:
        base = Image.new("RGBA", img.size, bg)
        base.alpha_composite(img)
        img = base
    return img


def to_rows(grid):
    return ["".join("." if v == CLEAR else KEYS[v] for v in row) for row in grid]


def pad_same(grids):
    """動畫各格補成同樣大小（底部、左邊對齊）。"""
    H = max(g.shape[0] for g in grids)
    W = max(g.shape[1] for g in grids)
    out = []
    for g in grids:
        p = np.full((H, W), CLEAR, dtype=np.int32)
        p[H - g.shape[0]:, :g.shape[1]] = g
        out.append(p)
    return out


def main(spec_path):
    spec_path = Path(spec_path)
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    src_dir = spec_path.parent
    name = spec["name"]
    width = spec["width"]
    outline = spec.get("outline", 0.12)
    out_dir = Path(spec.get("out", "art-out")) / name
    out_dir.mkdir(parents=True, exist_ok=True)

    sprites = {}
    anims = {}
    cell = None
    for pose, cfg in spec.get("poses", {}).items():
        idx = mark_background(to_index(Image.open(src_dir / cfg["src"])))
        x0, y0, x1, y1 = bbox(idx)
        idx = idx[y0:y1, x0:x1]
        if cell is None:
            cell = (x1 - x0) / width
        grid = trim(convert(idx, cell, outline))
        if cfg.get("flip"):
            grid = grid[:, ::-1]
        sprites[pose] = grid
        to_image(grid).save(out_dir / f"{pose}.png")
        print(f"{pose}: {grid.shape[1]}×{grid.shape[0]}")

    for anim, cfg in spec.get("animations", {}).items():
        idx = mark_background(to_index(Image.open(src_dir / cfg["strip"])))
        frames = split_strip(idx, cfg["frames"])
        fx0, _, fx1, _ = bbox(frames[cfg.get("base", 0)])
        a_cell = (fx1 - fx0) / cfg.get("width", width)  # 以 base 格的角色寬度換算，跟姿勢同寬
        grids = pad_same([convert(f, a_cell, outline) for f in frames])
        for i, g in enumerate(grids):  # 原始各格，用來找 patches 的區塊座標
            to_image(g).save(out_dir / f"{anim}_raw{i}.png")
        named = {"base": grids[cfg.get("base", 0)].copy()}
        for p in cfg.get("patches", []):
            g = named["base"].copy()
            (r0, r1), (c0, c1) = p["rows"], p["cols"]
            g[r0:r1, c0:c1] = grids[p["from"]][r0:r1, c0:c1]
            named[p["as"]] = g
        if "bob" in cfg:
            cut = round(named["base"].shape[0] * cfg["bob"].get("cut", 0.84))
            named["down"] = bob(named["base"], 1, cut)
            named["up"] = bob(named["base"], -1, cut)
        seq = cfg.get("sequence") or [[k, 300] for k in named]
        used = []
        for key, _ in seq:
            if key not in used:
                used.append(key)
        anims[anim] = [[f"{anim}_{k}", d] for k, d in seq]
        for i, key in enumerate(used):
            to_image(named[key]).save(out_dir / f"{anim}_{i}_{key}.png")
            sprites[f"{anim}_{key}"] = named[key]
        imgs = [to_image(named[k], PREVIEW_SCALE, PREVIEW_BG).convert("P", palette=Image.ADAPTIVE) for k, _ in seq]
        imgs[0].save(out_dir / f"{anim}.gif", save_all=True, append_images=imgs[1:],
                     duration=[d for _, d in seq], loop=0, disposal=2)
        print(f"{anim}: {len(used)} 格（{', '.join(used)}）")

    # 手修：sprite.json 的 touchups 逐格改色，例如 {"battle": [[12, 18, "w"]]}（x, y, 色盤字元，"." 為透明）
    for key, fixes in spec.get("touchups", {}).items():
        for x, y, ch in fixes:
            sprites[key][y, x] = CLEAR if ch == "." else KEYS.index(ch)
        to_image(sprites[key]).save(out_dir / f"{key}.png")

    # 影片動畫（T60）：sprite.json 的 clips，用 agent-sprite-forge 把 Veo 短片讀回姿勢圖的格子與色盤
    for anim, cfg in spec.get("clips", {}).items():
        import asf_clips  # 只有用到 clips 才需要 ffmpeg 與 ASF
        base = cfg.get("from", next(iter(spec["poses"])))
        sprite_png = out_dir / f"{base}.png"
        to_image(sprites[base]).save(sprite_png)  # 含手修
        clip = src_dir / cfg.get("clip", f"clips/{anim}.mp4")
        if not clip.is_file():
            asf_clips.veo_pack(sprite_png, cfg, out_dir / "veo" / anim, name, anim, src_dir.name)
            continue
        imgs, ms = asf_clips.read_clip(sprite_png, clip, cfg, anim, out_dir / "veo" / anim)
        for key in [k for k, _ in anims.get(anim, [])]:  # 影片取代同名的分格動畫
            sprites.pop(key, None)
        grids = pad_same([from_rgba(im) for im in imgs])
        anims[anim] = [[f"{anim}_{i}", d] for i, d in enumerate(ms)]
        for i, g in enumerate(grids):
            sprites[f"{anim}_{i}"] = g
            to_image(g).save(out_dir / f"{anim}_{i}.png")
        gif = [to_image(g, PREVIEW_SCALE, PREVIEW_BG).convert("P", palette=Image.ADAPTIVE) for g in grids]
        gif[0].save(out_dir / f"{anim}.gif", save_all=True, append_images=gif[1:], duration=ms, loop=0, disposal=2)
        print(f"{anim}: 影片讀回 {len(grids)} 格（{clip.name}）")

    # 預覽總表
    tiles = [to_image(g, PREVIEW_SCALE) for g in sprites.values()]
    gap = 12
    sheet = Image.new("RGBA", (sum(t.width for t in tiles) + gap * (len(tiles) + 1),
                               max(t.height for t in tiles) + gap * 2), PREVIEW_BG)
    x = gap
    for t in tiles:
        sheet.alpha_composite(t, (x, sheet.height - gap - t.height))
        x += t.width + gap
    sheet.save(out_dir / "preview.png")

    # 遊戲用 JS
    var = spec.get("js_name", name.upper())
    lines = [f"/* {name}：由 tools/pixelate.py 自 {src_dir.as_posix()}/sprite.json 產生，請勿手改；要改請改原圖或 sprite.json 後重跑。 */",
             f"const {var}_PALETTE = {json.dumps(PALETTE)};",
             f"const {var} = {{"]
    for key, g in sprites.items():
        lines.append(f"  {key}: [")
        lines += [f"    '{row}'," for row in to_rows(g)]
        lines.append("  ],")
    lines.append("};")
    # 動畫播放順序：[[格名, 毫秒], ...]，遊戲依序循環
    lines.append(f"const {var}_ANIMS = {json.dumps(anims, ensure_ascii=False)};")
    lines.append(f"globalThis.{var} = {var}; globalThis.{var}_PALETTE = {var}_PALETTE; globalThis.{var}_ANIMS = {var}_ANIMS;")
    (out_dir / f"{name}.js").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"輸出：{out_dir}/")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
