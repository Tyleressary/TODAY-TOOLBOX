# Pre-size the TODAY Cooking Club lockups for canvas use, and do nothing else
# to them: crop the transparent padding, scale to 400 wide with Lanczos on
# PREMULTIPLIED alpha (so no colour bleeds out of the transparent pixels at
# the edges), and write the result beside the sources.
#
# Why pre-size at all: the supplied artwork is 3854x3484 and the card draws it
# at 180px wide. The toolbox already learned that lesson once -- drawing the
# 11723px TODAY lockup at 247px cost 136ms a render against a ~37ms keystroke
# budget -- and assets/logo-black.build.py is the same script for that mark.
# 400 is over twice the drawn size, so the logo stays crisp if it grows again.
#
#     python3 assets/food/build-logos.py
#
# It also prints the number the card's corner is placed by. The lockup sits in
# a 45-degree corner, so what decides its clearance from the diagonal is how
# far its INK reaches toward whichever of its own bottom corners FACES that
# diagonal -- max(v - ratio x u) over the inked pixels, against 1.0 for the
# bounding box's own corner. A top-right triangle binds on the lockup's
# lower-left; the top-LEFT triangle the cards draw now binds on its
# lower-RIGHT, so both are printed and card-core.js's LOGO_DIAG_INK is the
# right-hand one. Recheck here if the artwork is ever resupplied.
#
# Sources in assets/food/source/ are the supplied files, untouched: original
# colours, transparency and proportions. They are the brand assets; these are
# the render copies.
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'source')
WIDTH = 400

for name in sorted(os.listdir(SRC)):
    if not name.endswith('.png'):
        continue
    im = Image.open(os.path.join(SRC, name)).convert('RGBA')

    box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    art = im.crop(box)
    th = max(1, round(art.size[1] * WIDTH / art.size[0]))

    # premultiply, resample, unpremultiply
    px = art.load()
    for y in range(art.size[1]):
        for x in range(art.size[0]):
            cr, cg, cb, ca = px[x, y]
            f = ca / 255
            px[x, y] = (int(cr * f + 0.5), int(cg * f + 0.5), int(cb * f + 0.5), ca)
    small = art.resize((WIDTH, th), Image.LANCZOS)
    sp = small.load()
    for y in range(th):
        for x in range(WIDTH):
            cr, cg, cb, ca = sp[x, y]
            if ca == 0:
                sp[x, y] = (0, 0, 0, 0)
            else:
                f = 255 / ca
                sp[x, y] = (min(255, int(cr * f + 0.5)), min(255, int(cg * f + 0.5)),
                            min(255, int(cb * f + 0.5)), ca)

    out = os.path.join(HERE, name)
    small.save(out, optimize=True)

    sw, sh = small.size
    ratio = sw / sh
    alpha = small.getchannel('A').load()
    ink = [(x, y) for y in range(sh) for x in range(sw) if alpha[x, y] > 24]
    left = max((y / sh) - ratio * (x / sw) for x, y in ink)
    right = max((y / sh) - ratio * ((sw - 1 - x) / sw) for x, y in ink)
    print('wrote', name, small.size, 'from', im.size, 'ratio', round(ratio, 4),
          '-- diagonal ink reach, lower-left', round(left, 4),
          '/ lower-right', round(right, 4), '(bounding box 1.0; the cards'
          ' draw a top-left corner, so the RIGHT one binds)')
