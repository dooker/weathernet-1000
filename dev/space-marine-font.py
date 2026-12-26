# Makes weathernet-1000/fonts/space-marine.woff2, IMPERIUM's title font (kept out of git, see .gitignore).
# Source: Space Marine Nominal by Joiro Hatgaya (2001, freeware), the web-font kit from
# cufonfonts.com/font/space-marine-2 (SM.woff). Needs fontTools and brotli:
#   python3 -I dev/space-marine-font.py SM.woff weathernet-1000/fonts/space-marine.woff2
# Adds the characters WeatherNet's titles need to Space Marine Nominal: - · Ä Ö Å Ü,
# and maps lowercase to the capitals. The font draws on a 25-unit grid, caps 25..275.
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib.tables._g_l_y_f import GlyphComponent, Glyph
src, out = sys.argv[1], sys.argv[2]
f = TTFont(src); glyf = f['glyf']; hmtx = f['hmtx']; order = f.getGlyphOrder()

def box_glyph(rects):
    p = TTGlyphPen(None)
    for x0, y0, x1, y1 in rects:  # clockwise, as TrueType expects for outer contours
        p.moveTo((x0, y0)); p.lineTo((x0, y1)); p.lineTo((x1, y1)); p.lineTo((x1, y0)); p.closePath()
    return p.glyph()

def add(name, glyph, adv):
    glyf[name] = glyph; hmtx[name] = (adv, 25)  # glyf adds the name to the glyph order

add('hyphen', box_glyph([(25, 125, 175, 175)]), 200)
add('periodcentered', box_glyph([(25, 125, 75, 175)]), 100)
# two dots or one square above the capital; the ascent grows below so the line box holds them
add('dieresiscap', box_glyph([(100, 295, 160, 345), (240, 295, 300, 345)]), 0)
add('ringcap', box_glyph([(170, 295, 230, 345)]), 0)

def composite(name, base, mark):
    g = Glyph(); g.numberOfContours = -1; g.components = []
    for n in (base, mark):
        c = GlyphComponent(); c.glyphName = n; c.x = c.y = 0; c.flags = 0x4 if n == base else 0; g.components.append(c)
    add(name, g, hmtx[base][0])

composite('Adieresis', 'A', 'dieresiscap'); composite('Odieresis', 'O', 'dieresiscap')
composite('Udieresis', 'U', 'dieresiscap'); composite('Aring', 'A', 'ringcap')
order = list(glyf.glyphOrder); f.setGlyphOrder(order)
for g in ('hyphen', 'periodcentered', 'dieresiscap', 'ringcap', 'Adieresis', 'Odieresis', 'Udieresis', 'Aring'):
    glyf[g].recalcBounds(glyf)
f['maxp'].numGlyphs = len(order)
extra = {0x2D: 'hyphen', 0x2010: 'hyphen', 0x2011: 'hyphen', 0xB7: 'periodcentered', 0x2022: 'periodcentered',
         0xC4: 'Adieresis', 0xD6: 'Odieresis', 0xDC: 'Udieresis', 0xC5: 'Aring',
         0xE4: 'Adieresis', 0xF6: 'Odieresis', 0xFC: 'Udieresis', 0xE5: 'Aring'}
for t in f['cmap'].tables:
    if not t.isUnicode(): continue
    for c in range(ord('a'), ord('z') + 1):
        if ord(chr(c).upper()) in t.cmap: t.cmap[c] = t.cmap[ord(chr(c).upper())]
    t.cmap.update(extra)
# The font's ascent was 300, the top of the capitals; the marks reach 345. Without room for them
# a title that clips its overflow cuts the dots off.
f['hhea'].ascent = f['OS/2'].sTypoAscender = f['OS/2'].usWinAscent = 360
if 'hdmx' in f: del f['hdmx']  # per-size widths would not list the new glyphs
f.flavor = 'woff2'; f.save(out)
print('saved', out, len(order), 'glyphs')
