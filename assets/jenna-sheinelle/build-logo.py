#!/usr/bin/env python3
"""Pre-size the Jenna & Sheinelle lockup for the card canvas.

Same pattern, and the same reason, as assets/logo-black.build.py and
assets/artkit/build-icons.py: the supplied file is kept untouched in
source/ and this writes what the card actually draws.

The supplied artwork is 295x166 with its ink in a 206x94 box -- about 30%
of the file is transparent padding, and padding is never neutral on a
canvas. logoRect() centres the lockup on the card's own axis and anchors
it by its box, so padding would shift the mark off that axis by however
much the padding is lopsided, and would make the drawn mark smaller than
the width it was given. Cropping to the ink is what makes
`LOGO_WIDTH = 203` mean the 203 the reference measures.

Nothing is recoloured, redrawn or stretched: this crops and nothing else,
and it prints the result so a resupplied asset can be rechecked rather
than assumed.
"""
import pathlib
from PIL import Image

HERE = pathlib.Path(__file__).parent
src = Image.open(HERE / 'source' / 'LOGOS TOP.png').convert('RGBA')
box = src.getchannel('A').getbbox()
out = src.crop(box)
out.save(HERE / 'logo-white.png')

# The inks, so a resupplied file can be checked rather than trusted.
seen = {}
for r, g, b, a in out.getdata():
    if a > 200:
        seen['#%02x%02x%02x' % (r, g, b)] = seen.get('#%02x%02x%02x' % (r, g, b), 0) + 1
top = sorted(seen.items(), key=lambda kv: -kv[1])[:3]
print('source   %dx%d' % src.size)
print('ink box  %s' % (box,))
print('written  logo-white.png  %dx%d  aspect %.3f' % (*out.size, out.size[0] / out.size[1]))
print('inks     %s' % ', '.join('%s x%d' % kv for kv in top))
