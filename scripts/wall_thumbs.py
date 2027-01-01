#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 sander

"""
生日照片墙缩略图生成器。

为什么需要
----------
用户直接把手机原图丢进 `src/static/login/wall/`（人像放 `wall/person/`），
单张 3–23MB、最大 8192×6144。照片墙只显示约 360×264 CSS px（DPR 2 ≈ 720px），
浏览器却要解码整张原图：15 张同时挂载时，解码内存可达 1GB+，切主题瞬间卡死。
这里预先生成 max 720px（人像 1440px）的 JPEG 缩略图到 `wall-opt/`，
LoginShell 的 import.meta.glob 只读缩略图目录。

用法
----
    python scripts/wall_thumbs.py          # 增量生成（源文件更新才重建）
    npm run wall:thumbs                    # 同上

输出保留相对路径（`person/` 子目录原样落到 `wall-opt/person/`）；扩展名统一 .jpg。
源文件删除后对应缩略图也会清理。
Vite 插件 `build/wall-thumbs.mjs` 会在 dev 启动 / 构建开始 / 新增图片时自动调用。
"""

from __future__ import annotations

import sys
from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:
    sys.stderr.write("缺少依赖：pillow\n请先运行：python -m pip install pillow\n")
    raise SystemExit(1)

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src/static/login/wall"
DST = ROOT / "src/static/login/wall-opt"

EXTS = {".jpg", ".jpeg", ".png", ".webp", ".avif"}
WALL_MAX = 720
PORTRAIT_MAX = 1440
WALL_QUALITY = 80
PORTRAIT_QUALITY = 82


def is_portrait(rel: Path) -> bool:
    return "person" in rel.parts[:-1] or "portrait" in rel.stem.lower()


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
        except (AttributeError, OSError):
            pass

    if not SRC.is_dir():
        sys.stderr.write(f"目录不存在：{SRC}\n")
        return 1
    DST.mkdir(parents=True, exist_ok=True)

    wanted: set[str] = set()
    changed = 0
    for src in sorted(SRC.rglob("*")):
        if not src.is_file() or src.suffix.lower() not in EXTS:
            continue
        rel = src.relative_to(SRC)
        out = (DST / rel).with_suffix(".jpg")
        out.parent.mkdir(parents=True, exist_ok=True)
        wanted.add(out.relative_to(DST).as_posix())
        if out.exists() and out.stat().st_mtime >= src.stat().st_mtime:
            continue
        portrait = is_portrait(rel)
        max_side = PORTRAIT_MAX if portrait else WALL_MAX
        quality = PORTRAIT_QUALITY if portrait else WALL_QUALITY
        try:
            with Image.open(src) as im:
                im = ImageOps.exif_transpose(im)
                if im.mode not in ("RGB", "L"):
                    im = im.convert("RGB")
                im.thumbnail((max_side, max_side), Image.LANCZOS)
                im.save(out, "JPEG", quality=quality, optimize=True, progressive=True)
            changed += 1
            print(f"{rel.as_posix()} -> {out.relative_to(DST).as_posix()} {im.size[0]}x{im.size[1]} {out.stat().st_size // 1024}KB")
        except Exception as exc:  # noqa: BLE001 - 单张失败不阻塞其他图片
            sys.stderr.write(f"跳过 {rel.as_posix()}: {exc}\n")

    removed = 0
    for stale in DST.rglob("*.jpg"):
        if stale.relative_to(DST).as_posix() not in wanted:
            stale.unlink()
            removed += 1
            print(f"删除过期缩略图 {stale.relative_to(DST).as_posix()}")

    print(f"完成：更新 {changed} 张，清理 {removed} 张，输出目录 {DST}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
