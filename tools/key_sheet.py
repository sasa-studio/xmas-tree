# 洋紅底貼紙集 → 一張張去背的方形 WebP
import sys
from PIL import Image, ImageFilter
import numpy as np
from scipy import ndimage as ndi
src, outdir, names = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
OUT = int(sys.argv[4]) if len(sys.argv) > 4 else 256
im = Image.open(src).convert('RGB')
a = np.asarray(im).astype(int)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
# 洋紅色：紅、藍高，綠低
mag = (r > 150) & (b > 150) & (g < 120) & (np.abs(r - b) < 90)
fg = ~mag
fg = ndi.binary_opening(fg, iterations=2)
lab, n = ndi.label(fg)
sizes = ndi.sum(fg, lab, range(1, n + 1))
objs = ndi.find_objects(lab)
big = [i + 1 for i, s in enumerate(sizes) if s > 4000]
# 依列、再依欄排序
big.sort(key=lambda i: (round(((objs[i-1][0].start + objs[i-1][0].stop) / 2) / (a.shape[0] / 4)), objs[i-1][1].start))
print('found', len(big))
for k, i in enumerate(big):
    if k >= len(names) or names[k] == '-': continue
    m = ndi.binary_fill_holes(lab == i)
    # 去掉邊緣殘留的洋紅色光暈
    alpha = Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.8))
    rgba = im.copy(); rgba.putalpha(alpha)
    ys, xs = np.where(m)
    crop = rgba.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    w, h = crop.size; s = max(w, h); p = int(s * .04)
    c = Image.new('RGBA', (s + 2 * p, s + 2 * p), (0, 0, 0, 0)); c.paste(crop, ((s - w) // 2 + p, (s - h) // 2 + p), crop)
    c.resize((OUT, OUT), Image.LANCZOS).save(f'{outdir}/{names[k]}.webp', quality=88, method=6)
    print(names[k], crop.size)
