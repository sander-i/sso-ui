#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 sander

"""
白底插画抠图：把纯色/近白背景的 JPG/PNG 抠成透明 PNG。

做法
----
1. 从图像四边做泛洪（flood fill），只把「与边缘连通且接近背景色」的像素判为背景。
   这样人物内部的白围裙、白色衣物不会被误删（它们不与边缘连通）。
2. 边缘去白蒙版：紧贴背景的 1px 像素通常是与白混合的半透明色，
   按亮度反推 alpha，并把颜色从白蒙版里反解出来，消除白边/灰边。
3. 羽化 + 裁掉四周全透明留白。

依赖
----
    python -m pip install pillow numpy

用法
----
    # 最简：输出同名 .png
    python scripts/cutout.py src/static/login/314715.jpg

    # 指定输出、容差、羽化
    python scripts/cutout.py in.jpg -o out.png --tolerance 20 --feather 0.6

    # 深色/浅色两种底色各出一张预览，便于检查边缘
    python scripts/cutout.py in.jpg --preview

    # 批量
    python scripts/cutout.py a.jpg b.jpg --outdir assets/cutout

    # 关闭裁边 / 关闭边缘去白
    python scripts/cutout.py in.jpg --no-crop --no-unmix

退出码
------
    0 成功；1 参数或依赖错误；2 未找到可用背景（图像四边都不接近背景色）
"""

from __future__ import annotations

import argparse
import sys
from collections import deque
from pathlib import Path

try:
    import numpy as np
    from PIL import Image, ImageFilter
except ImportError as exc:  # pragma: no cover
    sys.stderr.write(
        "缺少依赖：%s\n请先运行：python -m pip install pillow numpy\n" % exc
    )
    raise SystemExit(1)


def flood_background(rgb: np.ndarray, tolerance: int, bg: tuple[int, int, int]) -> np.ndarray:
    """从四边泛洪，返回背景掩码（True = 背景）。

    只把与边缘连通、且每个通道都在 tolerance 内的像素算作背景。
    """
    h, w = rgb.shape[:2]
    diff = np.abs(rgb.astype(np.int16) - np.array(bg, dtype=np.int16))
    near = np.all(diff <= tolerance, axis=2)

    visited = np.zeros((h, w), dtype=bool)
    queue: deque[tuple[int, int]] = deque()

    def seed(x: int, y: int) -> None:
        if near[y, x] and not visited[y, x]:
            visited[y, x] = True
            queue.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while queue:
        x, y = queue.popleft()
        if x > 0:
            seed(x - 1, y)
        if x < w - 1:
            seed(x + 1, y)
        if y > 0:
            seed(x, y - 1)
        if y < h - 1:
            seed(x, y + 1)

    return visited


def build_alpha(rgb: np.ndarray, background: np.ndarray, unmix: bool) -> np.ndarray:
    """由背景掩码生成 alpha，并可选地反解边缘白蒙版。返回 float32 的 RGB 与 alpha。"""
    alpha = np.where(background, 0.0, 1.0).astype(np.float32)

    if not unmix:
        return rgb.astype(np.float32), alpha

    # 与背景相邻、但自身不是背景的像素 = 边缘带
    edge = np.zeros_like(background)
    edge[1:, :] |= background[:-1, :]
    edge[:-1, :] |= background[1:, :]
    edge[:, 1:] |= background[:, :-1]
    edge[:, :-1] |= background[:, 1:]
    edge &= ~background

    # 越亮越接近白底，越应该透明
    lum = rgb.max(axis=2).astype(np.float32) / 255.0
    edge_alpha = np.clip((1.0 - lum) * 2.2, 0.0, 1.0)
    alpha[edge] = np.minimum(alpha[edge], edge_alpha[edge])

    # 反解白蒙版：C' = (C - (1 - a) * bg) / a
    safe = np.maximum(alpha, 1e-3)[..., None]
    unmixed = np.clip(
        (rgb.astype(np.float32) - (1.0 - safe) * 255.0) / safe, 0.0, 255.0
    )
    out_rgb = np.where(alpha[..., None] > 0, unmixed, rgb.astype(np.float32))
    return out_rgb, alpha


def cutout(
    src: Path,
    dst: Path,
    tolerance: int = 24,
    feather: float = 0.6,
    crop: bool = True,
    unmix: bool = True,
    bg: tuple[int, int, int] = (255, 255, 255),
) -> Image.Image:
    im = Image.open(src).convert("RGB")
    rgb = np.asarray(im)

    background = flood_background(rgb, tolerance, bg)
    ratio = float(background.mean())
    if ratio == 0.0:
        raise SystemExit(
            "未找到背景：图像四边都不在背景色 ±%d 内。"
            "可提高 --tolerance，或用 --bg 指定背景色。" % tolerance
        )
    if ratio > 0.98:
        raise SystemExit(
            "整张图都被判为背景（%.0f%%）。容差过大或背景色设置错误。" % (ratio * 100)
        )

    out_rgb, alpha = build_alpha(rgb, background, unmix)
    out = Image.fromarray(
        np.dstack([out_rgb, alpha * 255.0]).astype(np.uint8), "RGBA"
    )

    if feather > 0:
        out.putalpha(out.getchannel("A").filter(ImageFilter.GaussianBlur(feather)))

    if crop:
        bbox = out.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
        if bbox:
            out = out.crop(bbox)

    dst.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst, "PNG", optimize=True)
    return out


def write_preview(img: Image.Image, dst: Path) -> None:
    """深色 / 浅色两种底色并排，便于肉眼检查边缘与白边。"""
    w, h = img.size
    canvas = Image.new("RGBA", (w * 2, h), (0, 0, 0, 0))
    for i, color in enumerate(((246, 247, 249, 255), (16, 24, 39, 255))):
        layer = Image.new("RGBA", (w, h), color)
        layer.alpha_composite(img)
        canvas.alpha_composite(layer, (w * i, 0))
    dst.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(dst, "PNG", optimize=True)


def parse_bg(value: str) -> tuple[int, int, int]:
    parts = value.replace("#", "").split(",")
    if len(parts) == 1 and len(parts[0]) == 6:
        parts = [parts[0][0:2], parts[0][2:4], parts[0][4:6]]
        return tuple(int(p, 16) for p in parts)  # type: ignore[return-value]
    if len(parts) == 3:
        return tuple(int(p) for p in parts)  # type: ignore[return-value]
    raise argparse.ArgumentTypeError("--bg 需为 R,G,B 或 #RRGGBB")


def main(argv: list[str] | None = None) -> int:
    # Windows 控制台默认 GBK，中文帮助与提示会乱码；能改就改成 UTF-8。
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
        except (AttributeError, OSError):
            pass

    ap = argparse.ArgumentParser(
        description="白底插画抠图：输出透明 PNG",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    ap.add_argument("inputs", nargs="+", type=Path, help="输入图片，可多个")
    ap.add_argument("-o", "--output", type=Path, help="输出文件（仅单输入时可用）")
    ap.add_argument("--outdir", type=Path, help="输出目录（多输入时用）")
    ap.add_argument(
        "-t", "--tolerance", type=int, default=24,
        help="背景容差 0-255，默认 24。边缘有噪点或渐变时调大",
    )
    ap.add_argument(
        "--bg", type=parse_bg, default=(255, 255, 255),
        help="背景色，R,G,B 或 #RRGGBB，默认纯白",
    )
    ap.add_argument(
        "-f", "--feather", type=float, default=0.6,
        help="羽化半径（像素），默认 0.6；0 表示关闭",
    )
    ap.add_argument("--no-crop", action="store_true", help="不裁掉四周透明留白")
    ap.add_argument(
        "--no-unmix", action="store_true", help="不做边缘去白蒙版（会保留白边）",
    )
    ap.add_argument("--preview", action="store_true", help="另出深/浅底并排预览图")
    args = ap.parse_args(argv)

    if len(args.inputs) > 1 and args.output:
        ap.error("多个输入时请用 --outdir，不要用 -o")

    for src in args.inputs:
        if not src.is_file():
            sys.stderr.write("找不到输入文件：%s\n" % src)
            return 1

        if args.output and len(args.inputs) == 1:
            dst = args.output
        else:
            outdir = args.outdir or src.parent
            dst = outdir / (src.stem + "-cutout.png")

        img = cutout(
            src,
            dst,
            tolerance=args.tolerance,
            feather=args.feather,
            crop=not args.no_crop,
            unmix=not args.no_unmix,
            bg=args.bg,
        )
        print("%s -> %s (%dx%d)" % (src, dst, img.size[0], img.size[1]))

        if args.preview:
            preview = dst.with_name(dst.stem + "-preview.png")
            write_preview(img, preview)
            print("  预览：%s" % preview)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
