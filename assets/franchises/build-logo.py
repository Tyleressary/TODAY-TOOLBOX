#!/usr/bin/env python3
"""Pre-size the COMMERCIAL BREAK lockup for the card canvas.

Same pattern, and the same reason, as assets/logo-black.build.py,
assets/artkit/build-icons.py and assets/jenna-sheinelle/build-logo.py:
the file as supplied is kept untouched in source/ and this writes what
the card actually draws.

The supplied PNG is 13242x14643 with its ink in a 10534x2182 box -- so
roughly 89% of it is transparent padding, and the artwork is 34 times
wider than the 311px the card draws it at. Drawing that unchanged would
cost a resample of 194 million pixels on every render, against a ~37ms
keystroke budget, and the padding would put the mark nowhere near where
the layout places it. The SVG beside it is the same artwork as vectors
and is kept for whoever needs to re-cut it.

Nothing is recoloured or redrawn, and nothing needs to be: the inks are
#ffffff, #ff7059 and #ffe477 -- the brand's own white, coral and yellow.
They are printed so a resupplied asset can be rechecked rather than
assumed.
"""
import collections
import pathlib
from PIL import Image

Image.MAX_IMAGE_PIXELS = None          # the supplied file is 194 megapixels

HERE = pathlib.Path(__file__).parent
WIDTH = 622                            # 2x the 311 the card draws, for retina

src = Image.open(HERE / 'source' / 'Commercial break.png').convert('RGBA')
box = src.getchannel('A').getbbox()
ink = src.crop(box)
out = ink.resize((WIDTH, round(WIDTH * ink.height / ink.width)), Image.LANCZOS)
out.save(HERE / 'logo-commercial.png')

seen = collections.Counter(
    '#%02x%02x%02x' % p[:3] for p in ink.resize((600, 124)).getdata() if p[3] > 200)
print('source   %dx%d' % src.size)
print('ink box  %s  ->  %dx%d' % (box, ink.width, ink.height))
print('written  logo-commercial.png  %dx%d  aspect %.3f'
      % (*out.size, out.width / out.height))
print('inks     %s' % ', '.join('%s x%d' % kv for kv in seen.most_common(3)))
