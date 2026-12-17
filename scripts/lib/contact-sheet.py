"""Private, offline assembly of nine owned CDP screenshots. No external fonts."""
import hashlib
from io import BytesIO
import json
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFont


PROFILES = (('phone', 390, 844), ('tablet', 1180, 820), ('desktop', 1440, 900))
SCALES = (100, 120, 150)
RESAMPLE = getattr(Image, 'Resampling', Image).LANCZOS


def label(image, xy, text, size, color):
    try:
        face = ImageFont.load_default(size=size)
    except TypeError:  # Pillow versions with the original bitmap-only default font
        face = ImageFont.load_default()
        mask = Image.new('L', (len(text) * 6, 12))
        ImageDraw.Draw(mask).text((0, 0), text, fill=255, font=face)
        scaled = mask.resize((round(mask.width * size / 12), size), RESAMPLE)
        image.paste(color, xy, scaled)
    else:
        ImageDraw.Draw(image).text(xy, text, font=face, fill=color)


def compose(columns):
    """The parent passes metadata only. Derive names and verify bytes before decode."""
    if len(columns) != 3 or any(len(column) != 3 for column in columns):
        raise ValueError('incomplete matrix')
    canvas = Image.new('RGB', (2120, 2010), '#12181e')
    draw = ImageDraw.Draw(canvas)
    label(canvas, (38, 31), 'Viewport review', 43, '#f1f5f7')
    label(canvas, (1720, 44), 'GOLD EXPERIENCE    /    UI', 23, '#80d8c1')
    label(canvas, (40, 91), 'Columns: CSS viewport       Rows: root font scale       Horizontal excess is measured in CSS pixels.', 21, '#b5c3ca')
    draw.line((40, 139, 2080, 139), fill='#48545c', width=2)
    for i, (name, width, height) in enumerate(PROFILES):
        x = (40, 385, 1160)[i]
        target = (round(width * .62), round(height * .62))
        label(canvas, (x, 164), f'{name.title()}   {width} x {height}', 23, '#e7ecef')
        for j, scale in enumerate(SCALES):
            cell = columns[i][j]
            filename = f'{name}-{scale}.png'
            if (cell['filename'] != filename or cell['percent'] != scale or
                    cell['status'] != 'complete' or cell['cleanup'] not in ('none', 'restored')):
                raise ValueError('unverified cell')
            path = Path(filename)
            if not path.is_file() or path.is_symlink() or path.stat().st_size > 8 * 1024 * 1024:
                raise ValueError('invalid image source')
            data = path.read_bytes()
            if hashlib.sha256(data).hexdigest() != cell['sha256']:
                raise ValueError('image changed')
            with Image.open(BytesIO(data), formats=['PNG']) as source:
                if source.size != (width, height):
                    raise ValueError('viewport changed')
                tile = source.convert('RGB').resize(target, RESAMPLE)
                y = 219 + 595 * j
                label(canvas, (x, y), f"{scale}%   {cell['rootPx']:g}px", 20, '#80d8c1')
                excess = cell['overflowPx']
                if excess > 0:
                    label(canvas, (x+155, y+1), f'+{excess:g}px', 18, '#ffb783')
                canvas.paste(tile, (x, y+30))
    return canvas


if __name__ == '__main__':
    if sys.argv[1:] == ['--check']:
        sys.exit(0)
    compose(json.load(sys.stdin)).save(sys.stdout.buffer, format='PNG')
