#!/usr/bin/env python3
"""Pre-size the two Jenna & Sheinelle lockups for the card canvas.

Same pattern, and the same reason, as assets/logo-black.build.py and
assets/artkit/build-icons.py: each supplied file is kept untouched in
source/ and this writes what the card actually draws. It prints what every
file measures, so a resupplied asset is rechecked rather than assumed.

THE WHITE MARK is cropped to its ink and nothing else. The supplied artwork
is 295x166 with its ink in a 206x94 box -- about 30% of the file is
transparent padding, and padding is never neutral on a canvas. logoRect()
centres the lockup on the card's own axis and anchors it by its box, so
padding would shift the mark off that axis by however much the padding is
lopsided, and would make the drawn mark smaller than the width it was
given. Cropping to the ink is what makes `LOGO_WIDTH = 203` mean the 203
the reference measures.

THE COLOUR MARK IS PADDED INTO THE WHITE MARK'S OWN BOX RATIO, and that is
the one thing in this file that is not a crop. The reason is `logoRect()`
in app.js, which derives the lockup's drawn height from
`logoImgOf().height / .width` -- THE RESOLVED MARK'S OWN NATURAL SIZE. The
type is composed against that rect, and so are the dek gap, the bubble
guard and the text card's band, so two files of different proportions would
move the composition every time automatic contrast flipped the mark.

And they ARE different, measured at several alpha thresholds:

    threshold   logo-white.png        supplied colour
    alpha >= 1  206x94  -> 2.1915     1389x624 -> 2.2260
    alpha >= 64 205x92  -> 2.2283     1387x622 -> 2.2299
    alpha >=200 204x91  -> 2.2418     1385x621 -> 2.2303

The colour file is steady at 2.226-2.234 at every threshold because it is
1389px wide and measures accurately. The white file reads 2.1915 only at
`alpha >= 1`, which is what getbbox() crops at -- on a 206x94 file ONE ROW
of antialiasing at each edge is 1.6% of the height. So the white mark is
about 1.5px taller than its own artwork, and at LOGO_WIDTH 203 the two
files would give h=93 and h=91: a 2px jump in the composition on every flip.

The fix is NOT to re-crop the white file, which would move every Jenna card
and every recorded export for a correction nobody asked for. It is to give
the colour mark the same box: scaled to the full width of a canvas whose
ratio is exactly the white file's, and centred, so the slack above and
below IS the antialiasing fringe the white file already carries. Nothing is
stretched -- the residual below is asserted under 0.1%.
"""
import pathlib
from PIL import Image

HERE = pathlib.Path(__file__).parent
SRC = HERE / 'source'

# Four times the white mark's own 206x94, so 824/376 is exactly 206/94 and
# the mark is written at a higher resolution than the one it joins -- it is
# drawn at 203 wide either way, and a sharper source downscales better.
#
# FOUR rather than two or three, measured: the fringe is (94k - round(206k x
# 624/1389)) and it has to divide evenly or the mark sits half a pixel off
# its own centre. k=2 leaves 3px (off centre) at 59KB, k=3 divides but
# rounds the artwork to a 0.13% stretch at 94KB, k=4 leaves 6px and holds
# the stretch to 0.05% at 132KB. Correctness over bytes: the other lockups
# in this repository are 9-41KB and this one is a gradient wordmark, which
# is where the size goes.
SCALE = 4


def report(name, img, drawn_w=203):
    """Everything a resupplied file has to be checked against."""
    w, h = img.size
    box = img.getchannel('A').getbbox()
    r, g, b, a = 0, 0, 0, 0
    seen = {}
    for px in img.getdata():
        wt = px[3]
        if wt:
            r += px[0] * wt
            g += px[1] * wt
            b += px[2] * wt
            a += wt
        if wt > 200:
            k = '#%02x%02x%02x' % px[:3]
            seen[k] = seen.get(k, 0) + 1
    top = sorted(seen.items(), key=lambda kv: -kv[1])[:3]
    print('%-16s %dx%d  aspect %.4f  h@%d %.2f -> %d'
          % (name, w, h, w / h, drawn_w, drawn_w * h / w, round(drawn_w * h / w)))
    print('%-16s ink box %s   mean ink rgb(%.1f, %.1f, %.1f)'
          % ('', box, r / a, g / a, b / a))
    print('%-16s inks %s' % ('', ', '.join('%s x%d' % kv for kv in top)))
    return w, h


# ---- white: cropped to its ink, exactly as it has always been ----
white_src = Image.open(SRC / 'LOGOS TOP.png').convert('RGBA')
white = white_src.crop(white_src.getchannel('A').getbbox())
white.save(HERE / 'logo-white.png')
print('source           LOGOS TOP.png  %dx%d' % white_src.size)
ww, wh = report('logo-white.png', white)

# ---- colour: its own ink, scaled to the white mark's box ratio ----
col_src = Image.open(SRC / 'LOGOS COLOUR.webp').convert('RGBA')
col = col_src.crop(col_src.getchannel('A').getbbox())
cw, ch = col.size

box_w, box_h = ww * SCALE, wh * SCALE
art_h = round(box_w * ch / cw)
assert art_h <= box_h, 'the colour mark is taller than the white mark\'s box'

art = col.resize((box_w, art_h), Image.LANCZOS)
out = Image.new('RGBA', (box_w, box_h), (0, 0, 0, 0))
pad = (box_h - art_h) / 2
out.paste(art, (0, round(pad)))
out.save(HERE / 'logo-colour.png', optimize=True)

stretch = abs((box_w / art_h) / (cw / ch) - 1)
print('\nsource           LOGOS COLOUR.webp  %dx%d  ink %dx%d  aspect %.4f'
      % (*col_src.size, cw, ch, cw / ch))
report('logo-colour.png', out)
print('%-16s artwork %dx%d in a %dx%d box, %.1fpx of fringe each side'
      % ('', box_w, art_h, box_w, box_h, pad))
print('%-16s residual stretch %.4f%%' % ('', stretch * 100))
assert stretch < 0.001, 'the colour mark would be stretched by %.3f%%' % (stretch * 100)

# THE INVARIANT THE WHOLE BUILD EXISTS FOR: logoRect() reads the resolved
# mark's own ratio, so the two files must give the same drawn height.
assert box_w / box_h == ww / wh, 'the two marks no longer share a box ratio'
print('\nboth marks  aspect %.4f  ->  logoRect() h %d at LOGO_WIDTH 203'
      % (ww / wh, round(203 * wh / ww)))
