"""PROTOTYPE, throwaway. Question: what should ibbun's icon look like now that the app is karuta (ADR 0029)?
Five variants, switchable with ?variant= in index.html. Run: python build.py <folder with the font subsets>"""
import sys, math, json
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
fonts, here = Path(sys.argv[1]), Path(__file__).parent

def ok(l, c, h):
    a, b = c*math.cos(math.radians(h)), c*math.sin(math.radians(h))
    L, M, S = (l+.3963377774*a+.2158037573*b)**3, (l-.1055613458*a-.0638541728*b)**3, (l-.0894841775*a-1.291485548*b)**3
    rgb = (4.0767416621*L-3.3077115913*M+.2309699292*S, -1.2684380046*L+2.6097574011*M-.3413193965*S, -.0041960863*L-.7034186147*M+1.707614701*S)
    g = lambda x: 12.92*x if x <= .0031308 else 1.055*x**(1/2.4)-.055
    return "#" + "".join(f"{round(255*min(1,max(0,g(max(0,x))))):02x}" for x in rgb)
CARD, INK, RED, EDGE, LACQ, MAT, GOLD = ok(.96,.025,88), ok(.21,.012,70), ok(.50,.17,32), ok(.42,.08,160), ok(.26,.022,160), ok(.78,.07,101), ok(.84,.09,92)
MATLINE = ok(.72,.07,101)

def glyph(font, ch, cx, cy, size, fill):
    f = TTFont(fonts/f"{font}.font"); gs = f.getGlyphSet(); n = f.getBestCmap()[ord(ch)]
    b = BoundsPen(gs); gs[n].draw(b); x0,y0,x1,y1 = b.bounds; k = size/max(x1-x0, y1-y0)
    p = SVGPathPen(gs, ntos=lambda v: str(round(v))); gs[n].draw(p)
    return f'<path fill="{fill}" transform="translate({cx-(x0+x1)/2*k:.2f} {cy+(y0+y1)/2*k:.2f}) scale({k:.4f} {-k:.4f})" d="{p.getCommands()}"/>'
def card(x, y, w, h, rot, face=CARD, edge=EDGE, e=3, inner="", lift=2.5):
    return (f'<g transform="translate({x} {y}) rotate({rot})">'
            f'<rect x="{-w/2}" y="{-h/2+lift}" width="{w}" height="{h}" fill="{LACQ}" opacity=".55"/>'
            f'<rect x="{-w/2+e/2}" y="{-h/2+e/2}" width="{w-e}" height="{h-e}" fill="{face}" stroke="{edge}" stroke-width="{e}"/>{inner}</g>')
bar = lambda x, y, h, w=9: f'<rect x="{x-w/2}" y="{y}" width="{w}" height="{h}" fill="{INK}"/>'

V = {
 "A": ("The taken card", "One grab card, 文 handwritten on it, lifted off dark lacquer.", LACQ,
   card(50, 49, 60, 78, -9, e=5, lift=4, inner=glyph("KleeOne", "文", 0, 0, 46, INK).replace("<path", f'<path stroke="{INK}" stroke-width="22"'))),
 "B": ("The missing word", "A reading card set upright. The Sentence has a gap, and a red card drops into it.", EDGE,
   f'<rect x="9" y="9" width="82" height="82" fill="{CARD}"/>' + bar(77,19,62,7) + bar(50,19,13,7) + bar(50,73,8,7) + bar(23,19,40,7) + card(50, 52, 25, 33, 9, RED, RED, 1, lift=3)),
 "C": ("The seal", "文 cut by brush into a vermilion name stamp. The nearest to the icon you have.", RED,
   f'<rect x="10" y="10" width="80" height="80" rx="13" fill="none" stroke="{CARD}" stroke-width="4"/>' + glyph("YujiBoku", "文", 50, 50, 59, CARD)),
 "D": ("文 made of cards", "Four karuta cards laid on the mat so that they spell 文.", LACQ,
   card(50,61,14,62,44,CARD,LACQ,1.5,lift=0) + card(50,61,14,62,-44,CARD,LACQ,1.5,lift=0) + card(50,39,72,14,0,CARD,LACQ,1.5,lift=0) + card(51,19,14,20,-12,RED,RED,1,lift=0)),
 "E": ("The mat", "Three cards face down on tatami, and the fourth one taken. No writing at all.", MAT,
   "".join(f'<path d="M0 {y}H100" stroke="{MATLINE}" stroke-width="1.6"/>' for y in range(5,100,7)) +
   card(30,29,28,36,0,EDGE,GOLD,2.5) + card(30,71,28,36,0,EDGE,GOLD,2.5) + card(68,71,28,36,0,EDGE,GOLD,2.5) + card(69,29,31,41,14,RED,CARD,4,lift=5)),
}
def svg(bg, body, rx): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><clipPath id="c"><rect width="100" height="100" rx="{rx}"/></clipPath><g clip-path="url(#c)"><rect width="100" height="100" fill="{bg}"/>{body}</g></svg>'
data = {}
for k, (name, why, bg, body) in V.items():
    (here/f"{k}.svg").write_text(svg(bg, body, 22), encoding="utf-8")
    data[k] = dict(name=name, why=why, icon=svg(bg, body, 22), full=svg(bg, body, 0))
data["now"] = dict(icon=(here/"../icon.svg").read_text(encoding="utf-8"))
(here/"index.html").write_text((here/"template.html").read_text(encoding="utf-8").replace("__DATA__", json.dumps(data, ensure_ascii=False)), encoding="utf-8")
