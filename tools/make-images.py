#!/usr/bin/env python3
"""One product photo in, six files out: {thumb,card,full} x {avif,webp}.

usage: python3 tools/make-images.py <source-image> <product-id>

writes cat/img/products/<id>/{200,480,1200}.{avif,webp}
"""
import sys, os
from PIL import Image

SIZES = {'200': 200, '480': 480, '1200': 1200}

def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    src, pid = sys.argv[1], sys.argv[2]
    outdir = os.path.join('cat', 'img', 'products', pid)
    os.makedirs(outdir, exist_ok=True)
    im = Image.open(src).convert('RGB')
    for name, px in SIZES.items():
        h = round(im.height * px / im.width)
        r = im.resize((px, h), Image.LANCZOS)
        r.save(os.path.join(outdir, name + '.avif'), quality=70, speed=4)
        r.save(os.path.join(outdir, name + '.webp'), quality=82, method=6)
        print(pid, name, r.size)

if __name__ == '__main__':
    main()
