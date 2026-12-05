#!/usr/bin/env python3
"""用 agent-sprite-forge（ASF）把一支短影片讀回成「同一隻角色、同一套色盤」的逐格點陣動畫（TASKS.md T60）。

pixelate.py 會呼叫這裡，不用單獨跑。流程：
1. pixelate.py 先轉好 1 倍姿勢圖（例如 battle.png）。
2. sprite.json 的 "clips" 每個動作：
   - 還沒有影片：輸出「Veo 素材包」到 art-out/<name>/veo/<動作>/（input.png＋prompt.txt＋說明.txt），
     冠冠拿去 Gemini 用 Veo 生一支影片，存成 art-src/<角色>/clips/<動作>.mp4 推上來。
   - 有影片：ASF 把每格影片讀回原本姿勢圖的格子與色盤，挑出 N 格，變成動畫格。
   影片格子以姿勢圖為準，所以每一格都是同一隻角色、同樣的顏色，不會像 AI 分格那樣每格長得不一樣。

ASF 本體不放進 repo：tools/asf/fetch.sh 依 tools/asf/VERSION 下載固定版本到 tools/asf/cache/。
需要 numpy、Pillow（scipy 可選，有會比較快）與 ffmpeg。
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ASF_DIR = Path(os.environ.get("ASF_DIR", ROOT / "asf" / "cache"))
PIXEL_MOTION = ASF_DIR / "skills" / "video2dsprite" / "scripts" / "pixel_motion.py"
CANVAS = (1280, 720)  # ASF 預設影片畫布；Veo 出 16:9，會先縮成這個大小

VEO_GUIDE = """這是 {action} 動作的 Veo 素材包（{name}）。

1. 開 Gemini 新對話，選「影片」（Veo）。
2. 上傳這個資料夾的 input.png（洋紅底那張）當起始畫面。
3. 把 prompt.txt 全文貼上送出。影片要 16:9 橫的。
4. 下載影片，改名成 {action}.mp4，放進 repo 的 art-src/{folder}/clips/，推到分支（不要推 main）。
   GitHub Actions 會自動轉成逐格點陣，看 art-out/{name}/preview.png 和 {action}.gif。

不滿意可以重生一支覆蓋同一個檔名；一支影片只吃一次 Veo 額度。
"""


def ensure_asf():
    if PIXEL_MOTION.is_file():
        return
    fetch = ROOT / "asf" / "fetch.sh"
    print("下載 agent-sprite-forge（tools/asf/fetch.sh）…")
    subprocess.run(["bash", str(fetch)], check=True)


def run(cmd, what):
    """跑 ASF 指令；ASF 每個指令最後印一行 JSON。"""
    p = subprocess.run([sys.executable, "-I", str(PIXEL_MOTION), *cmd], capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit(f"ASF {what} 失敗：\n{p.stdout[-2000:]}\n{p.stderr[-2000:]}")
    return json.loads(p.stdout.strip().splitlines()[-1])


def prepare(sprite_png, cfg, job_dir):
    cmd = ["prepare", "--sprite", str(sprite_png), "--action", cfg.get("template", "attack"),
           "--facing", cfg.get("facing", "left"), "--duration", str(cfg.get("seconds", 8)),
           "--output-dir", str(job_dir)]
    if cfg.get("subject"):
        cmd += ["--subject", cfg["subject"]]
    if cfg.get("motion"):
        cmd += ["--extra", cfg["motion"]]
    return run(cmd, "prepare")


def veo_pack(sprite_png, cfg, out_dir, name, action, folder):
    """還沒有影片時：輸出給 Veo 用的 input.png 與 prompt.txt。"""
    ensure_asf()
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.parent.mkdir(parents=True, exist_ok=True)
    prepare(sprite_png, cfg, out_dir)
    for extra in ("master.png", "registration_job.json"):
        (out_dir / extra).unlink(missing_ok=True)
    (out_dir / "說明.txt").write_text(VEO_GUIDE.format(action=action, name=name, folder=folder), encoding="utf-8")
    print(f"{action}: 還沒有影片，Veo 素材包在 {out_dir}/")


def to_canvas(clip, tmp):
    """Veo 影片（1280×720 或 1920×1080）統一成 1280×720，ASF 才對得上格子。"""
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                            "stream=width,height", "-of", "csv=p=0", str(clip)],
                           capture_output=True, text=True, check=True).stdout.strip().split(",")
    w, h = int(probe[0]), int(probe[1])
    if (w, h) == CANVAS:
        return clip
    if abs(w / h - 16 / 9) > 0.01:
        sys.exit(f"{clip.name} 是 {w}×{h}，不是 16:9 橫向影片；請在 Veo 重生成橫的。")
    out = tmp / "clip720.mp4"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(clip), "-vf",
                    f"scale={CANVAS[0]}:{CANVAS[1]}:flags=lanczos", "-an", "-c:v", "libx264",
                    "-crf", "12", "-pix_fmt", "yuv420p", str(out)], check=True)
    return out


def read_clip(sprite_png, clip, cfg, action, review_dir):
    """有影片時：讀回成逐格 RGBA 圖與每格毫秒數。回傳 ([PIL.Image], [ms])。"""
    from PIL import Image

    ensure_asf()
    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        prepare(sprite_png, cfg, tmp / "job")
        frames = run(["frames", "--clip", str(to_canvas(clip, tmp)), "--job", str(tmp / "job"),
                      "--output-dir", str(tmp / "frames")], "frames")
        cmd = ["finish", "--frames-dir", str(tmp / "frames"), "--name", action, "--no-package",
               "--mode", cfg.get("mode", "action"), "--count", str(cfg.get("count", 4)),
               "--loop", cfg.get("loop", "oneshot"), "--output-dir", str(tmp / "finish")]
        if cfg.get("ms"):
            cmd += ["--ms", str(cfg["ms"])]
        if cfg.get("pick"):
            cmd += ["--pick", ",".join(str(v) for v in cfg["pick"])]
        done = run(cmd, "finish")
        # 給人看的檢查圖：全部影片格與挑出的格
        if review_dir.exists():
            shutil.rmtree(review_dir)
        review_dir.mkdir(parents=True)
        shutil.copy(tmp / "frames" / "frames-sheet.png", review_dir / "影片全部格.png")
        shutil.copy(tmp / "finish" / "review.png", review_dir / "挑出的格.png")
        (review_dir / "asf.json").write_text(json.dumps({"frames": frames, "finish": done}, ensure_ascii=False, indent=1),
                                             encoding="utf-8")
        for w in frames.get("warnings", []) + done.get("warnings", []):
            print(f"  ASF 提醒：{w}")
        imgs = [Image.open(p).convert("RGBA") for p in sorted((tmp / "finish" / "clean").glob("frame_*.png"))]
        return imgs, done["durationsMs"]
