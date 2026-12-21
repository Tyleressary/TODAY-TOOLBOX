#!/usr/bin/env python3
"""Pre-size the COMMERCIAL BREAK lockups for the card canvas.

Same pattern, and the same reason, as assets/logo-black.build.py,
assets/artkit/build-icons.py and assets/jenna-sheinelle/build-logo.py:
the files as supplied are kept untouched in source/ and this writes what
the card actually draws.

THERE ARE THREE, one per colour preset, because the lockup is the one
part of the composition that cannot be recoloured in code: it is artwork.
The references show it flat -- the card on yellow carries a lockup that
is entirely blue, the card on coral one that is entirely white -- and
the two files supplied for them are exactly that, one ink each. So
nothing here is recoloured or redrawn; the inks are printed so a
resupplied asset can be rechecked rather than assumed.

The original is 13242x14643 with its ink in a 10534x2182 box -- roughly
89% transparent padding -- and the two flat ones are 13870x2883 with ink
13342x2763, about 8%. Either way the artwork is many times wider than
the 311px the card draws it at, so drawing one unchanged would cost a
resample of tens of millions of pixels on every render against a ~37ms
keystroke budget, and the padding would put the mark nowhere near where
the layout places it. The SVG beside them is the original artwork as
vectors and is kept for whoever needs to re-cut it.
"""
import collections
import pathlib
from PIL import Image

Image.MAX_IMAGE_PIXELS = None          # the supplied files are up to 194 megapixels

HERE = pathlib.Path(__file__).parent
WIDTH = 622                            # 2x the 311 the card draws, for retina

# source file -> what the card loads. The first is the Blue preset's own
# multi-colour mark and its name is unchanged: renaming it would move the
# file the default card draws for no reason anyone could see.
JOBS = [
    ('Commercial break.png', 'logo-commercial.png'),
    ('Commercial break blue.png', 'logo-commercial-blue.png'),
    ('Commercial break white.png', 'logo-commercial-white.png'),
]

for name, out_name in JOBS:
    src = Image.open(HERE / 'source' / name).convert('RGBA')
    box = src.getchannel('A').getbbox()
    ink = src.crop(box)
    out = ink.resize((WIDTH, round(WIDTH * ink.height / ink.width)), Image.LANCZOS)
    out.save(HERE / out_name)

    seen = collections.Counter(
        '#%02x%02x%02x' % p[:3] for p in ink.resize((600, 124)).getdata() if p[3] > 200)
    print('source   %s  %dx%d' % (name, *src.size))
    print('ink box  %s  ->  %dx%d' % (box, ink.width, ink.height))
    print('written  %s  %dx%d  aspect %.3f'
          % (out_name, *out.size, out.width / out.height))
    print('inks     %s\n' % ', '.join('%s x%d' % kv for kv in seen.most_common(3)))
