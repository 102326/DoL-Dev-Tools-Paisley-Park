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


def annotate(tile, cell, width, height):
    # Draw only onto the smaller review copy. Source PNGs stay byte-identical.
    hints = cell['controls']
    if hints['changed']:
        return
    draw = ImageDraw.Draw(tile)
    colors = {'clipped': '#ffad43', 'centerMiss': '#ff5873'}
    for item in hints['details'][:8]:
        color = colors.get(item['reason'])
        if not color:
            continue
        x, y, w, h = item['rect']
        x0, y0 = max(0, x), max(0, y)
        x1, y1 = min(width, x + w), min(height, y + h)
        if x1 <= x0 or y1 <= y0:
            continue
        rect = (round(x0 * tile.width / width), round(y0 * tile.height / height),
                round(x1 * tile.width / width), round(y1 * tile.height / height))
        draw.rectangle(rect, outline='#241d28', width=4)
        draw.rectangle(rect, outline=color, width=2)


def compose(columns):
    """The parent passes metadata only. Derive names and verify bytes before decode."""
    if len(columns) != 3 or any(len(column) != 3 for column in columns):
        raise ValueError('incomplete matrix')
    canvas = Image.new('RGB', (2120, 2190), '#12181e')
    draw = ImageDraw.Draw(canvas)
    label(canvas, (38, 31), 'Viewport review', 43, '#f1f5f7')
    label(canvas, (1720, 44), 'GOLD EXPERIENCE    /    UI', 23, '#80d8c1')
    label(canvas, (40, 96), 'CLIP   Ancestor clips a control', 20, '#ffad43')
    label(canvas, (405, 96), 'MISS   Center hits another element', 20, '#ff7085')
    label(canvas, (842, 96), 'OFF   Outside viewport       SCROLL   Inside scroll area       +px   Horizontal excess', 20, '#b5c3ca')
    label(canvas, (1742, 96), 'Details in manifest.json', 20, '#b5c3ca')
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
                y = 220 + 653 * j
                hints = cell['controls']
                limited = hints['truncated'] or hints['changed'] or hints['unknown']
                annotate(tile, cell, width, height)
                label(canvas, (x, y), f"{scale}%   {cell['rootPx']:g}px", 20, '#80d8c1')
                excess = cell['overflowPx']
                if excess:
                    label(canvas, (x + 129, y + 1), f'+{excess:g}px', 18, '#ffb783')
                if limited:
                    label(canvas, (x + 228, y + 2), 'LIMITED', 16, '#ffb783')
                for dx, mark, key, color in [(0, 'CLIP', 'clipped', '#ffad43'), (70, 'MISS', 'centerMiss', '#ff7085'),
                                             (146, 'OFF', 'outside', '#bed8ed'), (210, 'SCROLL', 'scroll', '#bed8ed')]:
                    count = hints[key]
                    label(canvas, (x + dx, y + 30), f'{mark} {count}', 15, color if count else '#96a7b2')
                canvas.paste(tile, (x, y + 57))
                if j != 2:
                    draw.line((x, y + 631, x + target[0], y + 631), fill='#33434d', width=1)
    return canvas


if __name__ == '__main__':
    if sys.argv[1:] == ['--check']:
        sys.exit(0)
    compose(json.load(sys.stdin)).save(sys.stdout.buffer, format='PNG')
