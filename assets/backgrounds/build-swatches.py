#!/usr/bin/env python3
"""The six approved background assets, and the small swatches the toolbar draws.

THE CARD DRAWS THE SUPPLIED FILE ITSELF. These six JPEGs arrive at exactly
1200x1500 -- the card's own size -- so unlike every other piece of artwork in
this repository they need no cropping and no resizing to be drawn, and there
is no `source/` beside them holding a second copy of identical bytes. They
ARE the delivered artwork, committed once.

WHAT THIS SCRIPT WRITES is the 72x90 swatch each control button shows, and
nothing else. Pointing a 1200x1500 JPEG at a 26x32 box costs a full decode
and a scale per swatch -- the 136ms mistake `assets/logo-black.build.py`
records for the lockup, six times over at boot. The swatch keeps the card's
own 4:5, so what the button shows is the whole ground rather than a crop of
it, and `cover` in the stylesheet means the drawn box need not match that
ratio exactly.

IT ALSO PRINTS WHAT EACH FILE MEASURES, so a resupplied asset can be
rechecked rather than assumed -- the same reason `assets/food/build-logos.py`
prints its lockups' inks and `build-icons.py` prints the icons'. The two
ratios are the ones the engine's automatic contrast decides on: measured
here, charcoal wins on all six and white fails on all six, which is the
answer to the brief's "do not assume every supplied background requires
charcoal".

Run from anywhere:  python3 assets/backgrounds/build-swatches.py
"""

import pathlib
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
# The supplied names, kept exactly as delivered -- mixed case included. A
# mechanical rename would bury the change that matters, and the engine's own
# table is the one place the case is written down.
NAMES = ['Blue.jpg', 'Grey.jpg', 'purple.jpg', 'yellow.jpg', 'Red.jpg', 'Green.jpg']

CARD_W, CARD_H = 1200, 1500
SWATCH_W, SWATCH_H = 72, 90          # the card's own 4:5, at swatch size

WHITE = (255, 255, 255)
CHARCOAL = (0x36, 0x3B, 0x43)


def rel_lum(c):
    def f(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])


def contrast(a, b):
    x, y = rel_lum(a), rel_lum(b)
    hi, lo = max(x, y), min(x, y)
    return (hi + 0.05) / (lo + 0.05)


def mean_of(im):
    d = list(im.getdata())
    return tuple(sum(c[i] for c in d) / len(d) for i in range(3))


def main():
    out = HERE / 'swatch'
    out.mkdir(exist_ok=True)
    print(f'{"file":<12} {"size":<11} {"mean":<17} {"white":>6} {"charcoal":>9}  verdict')
    for name in NAMES:
        src = HERE / name
        im = Image.open(src).convert('RGB')
        if im.size != (CARD_W, CARD_H):
            raise SystemExit(
                f'{name} is {im.size[0]}x{im.size[1]}, not {CARD_W}x{CARD_H}. '
                'The card draws these 1:1 and must not stretch one; resupply it '
                'at the card size.')

        small = im.resize((SWATCH_W, SWATCH_H), Image.LANCZOS)
        small.save(out / (src.stem + '.jpg'), quality=92, optimize=True)

        m = mean_of(im.resize((60, 75), Image.LANCZOS))
        w, k = contrast(WHITE, m), contrast(CHARCOAL, m)
        print('%-12s %-11s %-17s %6.2f %9.2f  %s' % (
            name, f'{im.size[0]}x{im.size[1]}',
            '(%d, %d, %d)' % tuple(round(v) for v in m),
            w, k, 'charcoal' if k > w else 'white'))


if __name__ == '__main__':
    main()
