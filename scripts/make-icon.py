#!/usr/bin/env python3
"""Power HTML 应用图标生成器：输出 build/icon.png、build/icon.ico 与 public/favicon.png"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
S = 1024  # 超采样画布


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def make_master():
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = 58
    radius = 232

    # 1) 外投影底板
    shadow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([pad, pad + 26, S - pad, S - pad + 26], radius=radius, fill=(0, 0, 0, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(44))
    img.alpha_composite(shadow)

    # 2) 酸性黄绿渐变圆角方形（品牌主色）
    tile = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    td = ImageDraw.Draw(tile)
    top = (242, 255, 122)
    bottom = (214, 242, 35)
    for y in range(pad, S - pad):
        t = (y - pad) / (S - 2 * pad)
        col = lerp(top, bottom, t)
        td.line([(pad, y), (S - pad, y)], fill=col + (255,))
    mask = Image.new('L', (S, S), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([pad, pad, S - pad, S - pad], radius=radius, fill=255)
    tile.putalpha(mask)
    img.alpha_composite(tile)

    # 3) 内部细描边与顶部高光
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([pad + 5, pad + 5, S - pad - 5, S - pad - 5], radius=radius - 5,
                        outline=(255, 255, 255, 70), width=4)
    d.rounded_rectangle([pad, pad, S - pad, S - pad], radius=radius,
                        outline=(12, 14, 18, 60), width=4)

    # 4) 黑色几何 P 字母（与顶栏 Logo 风格统一）
    ink = (11, 12, 15, 255)
    # 竖干
    d.rounded_rectangle([286, 238, 398, 790], radius=34, fill=ink)
    # 碗部外轮廓
    d.rounded_rectangle([356, 238, 728, 592], radius=118, fill=ink)
    # 碗部内镂空（露出黄底）
    d.rounded_rectangle([430, 332, 626, 498], radius=44, fill=(228, 247, 56, 255))
    # 碗部内轻微高光
    d.rounded_rectangle([438, 340, 618, 354], radius=7, fill=(247, 255, 170, 160))
    # 右下珊瑚橙方块（点睛）
    d.rounded_rectangle([648, 648, 790, 790], radius=42, fill=(255, 107, 74, 255))
    d.rounded_rectangle([648, 648, 790, 790], radius=42, outline=(11, 12, 15, 230), width=18)
    # 顶部一个小黑点（节奏感）
    d.ellipse([648, 238, 728, 318], fill=ink)

    return img


def main():
    master = make_master()
    build = ROOT / 'build'
    public = ROOT / 'public'
    build.mkdir(exist_ok=True)
    public.mkdir(exist_ok=True)

    master.resize((512, 512), Image.LANCZOS).save(build / 'icon.png')
    master.resize((64, 64), Image.LANCZOS).save(public / 'favicon.png')

    sizes = [(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (24, 24), (16, 16)]
    master.resize((256, 256), Image.LANCZOS).save(build / 'icon.ico', format='ICO', sizes=sizes)
    print('生成:', build / 'icon.ico', build / 'icon.png', public / 'favicon.png')


if __name__ == '__main__':
    main()