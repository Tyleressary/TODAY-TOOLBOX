# Pre-size the TODAY Artkit application branding for the interface, and do
# nothing else to it.
#
# Same lesson as assets/logo-black.build.py and assets/food/build-logos.py:
# the supplied files are far bigger than anything the interface draws, and
# the two ICONS carry a great deal of transparent padding -- about half of
# each 3753x3433 canvas. Pointed at the page unchanged, an icon would render
# a fraction of its box and sit off its own centre, which is exactly the
# fault that note records for the Social Card's lockup.
#
# So each icon is CROPPED TO ITS INK and then written at a size the control
# can draw sharply:
#
#   icon-home.png / icon-download.png   96px, against a 34px control and a
#                                       19px glyph -- 2.8x and 5x
#   artkit-logo.png                     720px wide, which is what the two
#                                       existing lockups are, so a header
#                                       can swap one for the other
#
# Nothing is recoloured or redrawn. The icons arrive as #652e84, which is
# --purple-600 in the palette already, and the logo as black plus #ff503c,
# the brand coral; both are reported below so a resupplied asset can be
# checked rather than assumed.
#
#   python3.12 assets/artkit/build-icons.py
#
# Run it from the repository root. It reads source/ and writes beside it.
import pathlib
from collections import Counter

from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE / 'source'

# The HEIGHT is the target and the width is derived, not the other way
# round: at a round 720 wide the height rounds 99.28 to 99 and the lockup
# comes out 7.273:1 against the artwork's 7.252, a 0.3% stretch. Fixing the
# height instead lands it on 7.253. (The 720x98 the two canvas lockups share
# is a canvas constraint -- logoRect() must be identical for either -- and
# this file is never drawn on a canvas, so it is free to be 718.)
LOGO_H = 99
ICON_PX = 96          # 2.8x the 34px home control, 5x the 19px glyph


def report(name, im):
    """Say what the file actually contains, so a swap can be rechecked."""
    px = [p for p in im.convert('RGBA').getdata() if p[3] > 200]
    top = Counter(p[:3] for p in px).most_common(3)
    inks = ', '.join('#%02x%02x%02x' % c for c, _ in top)
    print(f'  {name:<22} {im.size[0]}x{im.size[1]}  ink: {inks}')


def build_logo():
    src = Image.open(SRC / 'today artkit logo.png').convert('RGBA')
    report('source lockup', src)
    ar = src.size[0] / src.size[1]
    w = round(LOGO_H * ar)
    out = src.resize((w, LOGO_H), Image.LANCZOS)
    out.save(HERE / 'artkit-logo.png')
    print(f'  -> artkit-logo.png       {w}x{LOGO_H}  '
          f'aspect {w / LOGO_H:.3f} against the artwork\'s {ar:.3f}')


def build_icon(src_name, out_name):
    src = Image.open(SRC / src_name).convert('RGBA')
    box = src.getbbox()                     # the ink, without its padding
    ink = src.crop(box)
    report(f'source {src_name}', src)
    # Square the crop about the ink's own centre so the two icons sit on one
    # optical axis in the header, whatever shape each happens to be.
    w, h = ink.size
    side = max(w, h)
    square = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    square.paste(ink, ((side - w) // 2, (side - h) // 2))
    out = square.resize((ICON_PX, ICON_PX), Image.LANCZOS)
    out.save(HERE / out_name)
    pad = (1 - (w * h) / (src.size[0] * src.size[1])) * 100
    print(f'  -> {out_name:<22} {ICON_PX}x{ICON_PX}  '
          f'cropped from {src.size[0]}x{src.size[1]} '
          f'({pad:.0f}% of it was padding)')


if __name__ == '__main__':
    print('TODAY Artkit branding:')
    build_logo()
    build_icon('home.png', 'icon-home.png')
    build_icon('download.png', 'icon-download.png')
