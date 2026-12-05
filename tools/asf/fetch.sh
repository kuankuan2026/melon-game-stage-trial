#!/usr/bin/env bash
# 下載固定版本的 agent-sprite-forge 到 tools/asf/cache/（不進 git）。
# 只抓 skills/ 與 shared/（約 8 MB），不抓展示用影片。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
sha="$(grep -v '^#' "$here/VERSION" | head -1 | tr -d '[:space:]')"
dest="$here/cache"
if [ -f "$dest/.sha" ] && [ "$(cat "$dest/.sha")" = "$sha" ]; then
  echo "agent-sprite-forge $sha 已在 $dest"; exit 0
fi
rm -rf "$dest"
git init -q "$dest"
git -C "$dest" remote add origin https://github.com/0x0funky/agent-sprite-forge.git
git -C "$dest" config core.sparseCheckout true
printf 'skills/\nshared/\nLICENSE\nTHIRD_PARTY_NOTICES.md\n' > "$dest/.git/info/sparse-checkout"
git -C "$dest" fetch -q --depth 1 --filter=blob:none origin "$sha"
git -C "$dest" checkout -q FETCH_HEAD
echo "$sha" > "$dest/.sha"
echo "agent-sprite-forge $sha 下載完成：$dest"
