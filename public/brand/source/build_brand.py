#!/usr/bin/env python3
"""SchoolOS brand library generator (v1). Run: python3 build_brand.py
Outputs public/brand/** and a zip. Wordmark lettering is outlined from Fira Sans (SIL OFL 1.1)."""
import os, math, json, shutil, subprocess, struct, zipfile, glob, re
from PIL import Image, ImageCms
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = '/home/claude/out/schoolos-brand'
B = ROOT + '/public/brand'
if os.path.exists(ROOT):
    shutil.rmtree(ROOT)
for d in ['logo', 'favicons', 'social', 'product', 'product/email', 'print', 'source']:
    os.makedirs(f'{B}/{d}', exist_ok=True)

# ---------- tokens ----------
BLUE, BLUE_D, SEC = '#1E40AF', '#2563EB', '#3B82F6'
AMB, AMB_D = '#D97706', '#F59E0B'
NAVY, SLATE, BORDER, BG = '#1E3A8A', '#475569', '#DBEAFE', '#F8FAFC'
WHITE, BLACK = '#FFFFFF', '#000000'
SRGB = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()


def n(v):
    s = f'{v:.2f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


# ---------- fonts (outlined) ----------
FD = '/usr/share/fonts/truetype/google-fonts/ofl/firasans/FiraSans-%s.ttf'


class Face:
    def __init__(s, path):
        s.f = TTFont(path)
        s.gs = s.f.getGlyphSet()
        s.cmap = s.f.getBestCmap()
        s.upm = s.f['head'].unitsPerEm
        s.cap = s.f['OS/2'].sCapHeight

    def run(s, text, size, x=0, y=0, track=0):
        k = size / s.upm
        pen = SVGPathPen(s.gs, ntos=n)
        bp = BoundsPen(s.gs)
        cx = x
        for ch in text:
            g = s.cmap[ord(ch)]
            s.gs[g].draw(TransformPen(pen, (k, 0, 0, -k, cx, y)))
            s.gs[g].draw(TransformPen(bp, (k, 0, 0, -k, cx, y)))
            cx += s.gs[g].width * k + track
        return pen.getCommands(), cx - x - track, bp.bounds

    def adv(s, text, size, track=0):
        return s.run(text, size, 0, 0, track)[1]


F = {w: Face(FD % w) for w in ['Regular', 'Medium', 'SemiBold', 'Bold']}


def T(face, text, size, x, y, fill, track=0, anchor='start', extra=''):
    d, adv, _ = face.run(text, size, 0, 0, track)
    x0 = x - adv / 2 if anchor == 'middle' else (x - adv if anchor == 'end' else x)
    return f'<path transform="translate({n(x0)} {n(y)})" fill="{fill}"{extra} d="{d}"/>'


def wrap(face, text, size, maxw, track=0):
    lines, cur = [], ''
    for w in text.split():
        t = (cur + ' ' + w).strip()
        if face.adv(t, size, track) <= maxw or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    lines.append(cur)
    return lines


# ---------- registry ----------
REC = []


def rec(path, kind, size, src, use, alt):
    REC.append(dict(path=path, kind=kind, size=size, source=src, use=use, alt=alt))


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


def svgdoc(vb, body, title, desc, uid, wh=None, defs=''):
    wa = f' width="{wh[0]}" height="{wh[1]}"' if wh else ''
    df = f'<defs>{defs}</defs>\n' if defs else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"{wa} role="img" '
            f'aria-labelledby="{uid}-t {uid}-d">\n<title id="{uid}-t">{esc(title)}</title>\n'
            f'<desc id="{uid}-d">{esc(desc)}</desc>\n{df}{body}\n</svg>\n')


def wsvg(rel, svg, use, alt):
    p = f'{B}/{rel}'
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w').write(svg)
    m = re.search(r'viewBox="([^"]+)"', svg).group(1).split()
    rec(rel, 'svg', f'vector, viewBox {m[2]}x{m[3]}', '-', use, alt)


def raster(svg_rel, png_rel, w=None, h=None, use='', alt='', opaque=False, srcfile=None):
    a = ['rsvg-convert']
    if w:
        a += ['-w', str(w)]
    if h:
        a += ['-h', str(h)]
    a += [f'{B}/{svg_rel}', '-o', f'{B}/{png_rel}']
    subprocess.run(a, check=True)
    im = Image.open(f'{B}/{png_rel}')
    kw = {}
    if im.width >= 120:
        kw['icc_profile'] = SRGB
    if opaque:
        im = im.convert('RGB')
    im.save(f'{B}/{png_rel}', optimize=True, **kw)
    rec(png_rel, 'png', f'{im.width}x{im.height}', svg_rel, use, alt)
    return im.size


# ---------- the mark (64 grid) ----------
def stroke_poly(pts, w):
    h = w / 2

    def unit(a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy)
        return dx / l, dy / l
    u0, u1 = unit(pts[0], pts[1]), unit(pts[1], pts[2])
    n0, n1 = (-u0[1], u0[0]), (-u1[1], u1[0])

    def mit(p, na, nb):
        k = h / (1 + na[0] * nb[0] + na[1] * nb[1])
        return (p[0] + (na[0] + nb[0]) * k, p[1] + (na[1] + nb[1]) * k)
    neg = lambda v: (-v[0], -v[1])
    L = [(pts[0][0] + n0[0] * h, pts[0][1] + n0[1] * h), mit(pts[1], n0, n1),
         (pts[2][0] + n1[0] * h, pts[2][1] + n1[1] * h)]
    R = [(pts[0][0] - n0[0] * h, pts[0][1] - n0[1] * h), mit(pts[1], neg(n0), neg(n1)),
         (pts[2][0] - n1[0] * h, pts[2][1] - n1[1] * h)]
    poly = L + R[::-1]
    return 'M' + 'L'.join(f'{n(x)} {n(y)}' for x, y in poly) + 'Z'


SH = 'M32 4L53.1 11.3Q55 12 55 14V30C55 45 45 55 32 60C19 55 9 45 9 30V14Q9 12 10.9 11.3Z'
PL = 'M30.8 22C26 18.6 20.5 17.8 15.5 18.8V36.8C20.5 35.8 26 36.4 30.8 39.8Z'
PR = 'M33.2 22C38 18.6 43.5 17.8 48.5 18.8V36.8C43.5 35.8 38 36.4 33.2 39.8Z'
CK = stroke_poly([(26, 48), (30.5, 52.2), (39.5, 43.5)], 3.8)
# favicon simplification: bigger shield, chunkier book, no check
FSH = 'M32 2L56.1 9.9Q58 10.5 58 12.5V31C58 47 47 58 32 63C17 58 6 47 6 31V12.5Q6 10.5 7.9 9.9Z'
FPL = 'M30 20C24 15.5 16.5 15 11.5 16.8V40C16.5 38.4 24 39 30 43.5Z'
FPR = 'M34 20C40 15.5 47.5 15 52.5 16.8V40C47.5 38.4 40 39 34 43.5Z'

VARS = ['light', 'dark', 'mono-blue', 'mono-white', 'mono-black', 'currentcolor']
MONO = {'mono-blue': BLUE, 'mono-white': WHITE, 'mono-black': BLACK, 'currentcolor': 'currentColor'}


def sym_body(v, fav=False):
    s, pl, pr, ck = (FSH, FPL, FPR, None) if fav else (SH, PL, PR, CK)
    if v in ('light', 'dark'):
        sc, ac = (BLUE, AMB) if v == 'light' else (BLUE_D, AMB_D)
        out = f'<path fill="{sc}" d="{s}"/><path fill="{WHITE}" d="{pl}{pr}"/>'
        if ck:
            out += f'<path fill="{ac}" d="{ck}"/>'
        return out
    c = MONO[v]
    return f'<path fill="{c}" fill-rule="evenodd" d="{s}{pl}{pr}{ck or ""}"/>'


def sym_g(v, x, y, k=1.0, fav=False):
    """place the symbol (tight bbox for main mark) at x,y scaled k."""
    ox, oy = (6, 2) if fav else (9, 4)
    return f'<g transform="translate({n(x)} {n(y)}) scale({n(k)}) translate({-ox} {-oy})">{sym_body(v, fav)}</g>'


SYM_VB = '9 4 46 56'  # tight viewBox of the main mark

# ---------- wordmark (outlined Fira Sans: School SemiBold + OS Bold) ----------


class WM:
    def __init__(s, cap):
        sb, bd = F['SemiBold'], F['Bold']
        s.size = cap / (sb.cap / sb.upm)
        tr = -0.008 * s.size
        d1, a1, b1 = sb.run('School', s.size, 0, 0, tr)
        gap = 0.012 * s.size
        d2, a2, b2 = bd.run('OS', s.size, a1 + tr + gap, 0, tr)
        s.xmin = b1[0]
        s.w = b2[2] - b1[0]
        s.asc = -min(b1[1], b2[1])
        s.d1, s.d2, s.cap_ = d1, d2, cap

    def g(s, v, x, y):
        if v == 'light':
            c1, c2 = NAVY, BLUE_D
        elif v == 'dark':
            c1, c2 = WHITE, SEC
        else:
            c1 = c2 = MONO[v]
        return (f'<g transform="translate({n(x - s.xmin)} {n(y)})"><path fill="{c1}" d="{s.d1}"/>'
                f'<path fill="{c2}" d="{s.d2}"/></g>')


def lockup_h(v, cap=24, gap=16):
    wm = WM(cap)
    sh, sw = 56, 46
    body = sym_g(v, 0, 0) + wm.g(v, sw + gap, sh / 2 + cap / 2)
    return sw + gap + wm.w, sh, body


def lockup_stacked(v, cap=22, sh=72, gap=16):
    wm = WM(cap)
    k = sh / 56
    sw = 46 * k
    W = max(sw, wm.w)
    body = sym_g(v, (W - sw) / 2, 0, k) + wm.g(v, (W - wm.w) / 2, sh + gap + wm.asc)
    return W, sh + gap + wm.asc, body


def wordmark_only(v, cap=24):
    wm = WM(cap)
    return wm.w, wm.asc, wm.g(v, 0, wm.asc)


# ---------- monogram ----------
def monogram_parts():
    bd = F['Bold']
    size = 34 / (bd.cap / bd.upm)
    d0, adv, b = bd.run('S', size, 0, 0)
    r, gap = 3.6, 4.2
    total = (b[2] - b[0]) + gap + 2 * r
    x0 = 32 - total / 2 - b[0]
    cy = 32 - (b[1] + b[3]) / 2
    d, _, b2 = bd.run('S', size, x0, cy)
    cx = b2[2] + gap + r
    dot_cy = cy - r
    dot = f'M{n(cx - r)} {n(dot_cy)}a{r} {r} 0 1 0 {n(2 * r)} 0a{r} {r} 0 1 0 {n(-2 * r)} 0Z'
    return d, dot


TILE = 'M14 0H50A14 14 0 0 1 64 14V50A14 14 0 0 1 50 64H14A14 14 0 0 1 0 50V14A14 14 0 0 1 14 0Z'
MG_S, MG_DOT = monogram_parts()


def mono_body(v):
    if v in ('light', 'dark'):
        tc, dc = (BLUE, AMB) if v == 'light' else (BLUE_D, AMB_D)
        return f'<path fill="{tc}" d="{TILE}"/><path fill="{WHITE}" d="{MG_S}"/><path fill="{dc}" d="{MG_DOT}"/>'
    return f'<path fill="{MONO[v]}" fill-rule="evenodd" d="{TILE}{MG_S}{MG_DOT}"/>'


# ======================================================================
# DELIVERABLE 1: LOGO SYSTEM
# ======================================================================
VAR_TXT = {'light': 'for light backgrounds', 'dark': 'for dark backgrounds',
           'mono-blue': 'one color, brand blue', 'mono-white': 'one color, white',
           'mono-black': 'one color, black', 'currentcolor': 'one color, inherits CSS color'}
KIND_ALT = {
    'symbol': 'SchoolOS symbol: a shield holding an open book, with a check mark below the book',
    'wordmark': 'SchoolOS wordmark in custom outlined lettering',
    'primary': 'SchoolOS logo: shield symbol with open book and check mark, beside the word SchoolOS',
    'stacked': 'SchoolOS logo: shield symbol with open book and check mark above the word SchoolOS',
    'monogram': 'SchoolOS monogram: the letter S followed by a dot, inside a rounded square',
}
KIND_USE = {
    'symbol': 'Avatars, loading states, tight spaces, favicon source (use favicon variant at 24px and below)',
    'wordmark': 'Text-only contexts, footers, partner lines',
    'primary': 'Default logo: app header, website nav, documents, email',
    'stacked': 'Square or centered spaces: login card, splash, covers, slide titles',
    'monogram': 'Alternative app icon, small round avatars, notification badges',
}
BASE_H = {'symbol': 64, 'wordmark': 32, 'primary': 48, 'stacked': 120}
LOGO_SVG = {}
for kind in ['symbol', 'wordmark', 'primary', 'stacked', 'monogram']:
    for v in VARS:
        if kind == 'symbol':
            vb, body = SYM_VB, sym_body(v)
        elif kind == 'monogram':
            vb, body = '0 0 64 64', mono_body(v)
        else:
            w_, h_, body = {'wordmark': wordmark_only, 'primary': lockup_h, 'stacked': lockup_stacked}[kind](v)
            vb = f'0 0 {n(w_)} {n(h_)}'
        name = f'schoolos-{kind}-{v}'
        alt = f'{KIND_ALT[kind]} ({VAR_TXT[v]})'
        wsvg(f'logo/{name}.svg', svgdoc(vb, body, f'SchoolOS {kind}', alt, name), KIND_USE[kind], alt)
        LOGO_SVG[(kind, v)] = vb
        if v != 'currentcolor':
            for sc in (1, 2, 3):
                if kind == 'monogram':
                    kw = dict(w=64 * sc, h=64 * sc)
                else:
                    kw = dict(h=BASE_H[kind] * sc)
                raster(f'logo/{name}.svg', f'logo/{name}@{sc}x.png', use=KIND_USE[kind], alt=alt, **kw)

# favicon simplification (adaptive SVG) and PNG-source
fav_alt = 'SchoolOS favicon: a bold blue shield holding a simplified open book'
fav_svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-labelledby="fav-t fav-d">\n'
           '<title id="fav-t">SchoolOS favicon</title>\n<desc id="fav-d">' + fav_alt + '</desc>\n'
           '<style>.s{fill:#1E40AF}.p{fill:#fff}@media (prefers-color-scheme:dark){.s{fill:#3B82F6}}</style>\n'
           f'<path class="s" d="{FSH}"/><path class="p" d="{FPL}{FPR}"/>\n</svg>\n')
wsvg('favicons/favicon.svg', fav_svg, '<link rel="icon" type="image/svg+xml">; adapts to dark browser UI', fav_alt)
for v in ['light', 'dark', 'mono-blue', 'mono-white', 'mono-black', 'currentcolor']:
    name = f'schoolos-symbol-favicon-{v}'
    wsvg(f'logo/{name}.svg', svgdoc('6 2 52 61', sym_body(v, fav=True), 'SchoolOS favicon symbol',
                                    fav_alt + f' ({VAR_TXT[v]})', name),
         'Simplified mark for 16 to 32 px UI use (no check, thicker book)', fav_alt)
# solid-color source for PNG/ICO favicons (mid blue reads on light and dark tab strips)
png_src = svgdoc('0 0 64 64', f'<path fill="{BLUE_D}" d="{FSH}"/><path fill="#FFFFFF" d="{FPL}{FPR}"/>',
                 'SchoolOS favicon raster source', fav_alt, 'favpng')
wsvg('source/favicon-raster-source.svg', png_src, 'Source for favicon PNG/ICO (uses #2563EB)', fav_alt)

# ======================================================================
# DELIVERABLE 2: FAVICONS AND PWA ICONS
# ======================================================================
FV = 'favicons'
for s in (16, 32, 48):
    raster('source/favicon-raster-source.svg', f'{FV}/favicon-{s}x{s}.png', w=s, h=s,
           use=f'Browser tab icon {s}px', alt=fav_alt)


def write_ico(path, pngs):
    hdr = struct.pack('<HHH', 0, 1, len(pngs))
    off = 6 + 16 * len(pngs)
    ents, data = b'', b''
    for p in pngs:
        b = open(p, 'rb').read()
        w, h = Image.open(p).size
        ents += struct.pack('<BBBBHHII', w, h, 0, 0, 1, 32, len(b), off)
        off += len(b)
        data += b
    open(path, 'wb').write(hdr + ents + data)


write_ico(f'{B}/{FV}/favicon.ico', [f'{B}/{FV}/favicon-{s}x{s}.png' for s in (16, 32, 48)])
rec(f'{FV}/favicon.ico', 'ico', '16, 32, 48', 'source/favicon-raster-source.svg', 'Legacy and default /favicon.ico', fav_alt)


def app_icon_svg(size, k, bg=BLUE, name='appicon', maskable=False):
    """full-bleed tile with white shield (book cut out to tile color) and amber check.
    k = shield scale in px per grid unit for a 1024 canvas; scaled by size/1024 via viewBox."""
    body = (f'<rect width="1024" height="1024" fill="{bg}"/>'
            f'<g transform="translate(512 512) scale({n(k)}) translate(-32 -32)">'
            f'<path fill="{WHITE}" fill-rule="evenodd" d="{SH}{PL}{PR}"/><path fill="{AMB_D}" d="{CK}"/></g>')
    alt = 'SchoolOS app icon: white shield with an open book and amber check on a deep blue square'
    return svgdoc('0 0 1024 1024', body, 'SchoolOS app icon', alt, name), alt


for fn, k, px, opq, use in [
    ('app-icon-master-1024', 11.6, 1024, True, '1024 master app icon (store listings, source for all exports)'),
    ('apple-touch-icon', 11.6, 180, True, 'iOS home screen, 180px, full bleed, no transparency'),
    ('android-chrome-192x192', 11.6, 192, True, 'Android/PWA icon, purpose any'),
    ('android-chrome-512x512', 11.6, 512, True, 'Android/PWA icon, purpose any (splash)'),
    ('maskable-512x512', 10.2, 512, True, 'PWA maskable icon, art inside central 80% circle'),
]:
    svg, alt = app_icon_svg(px, k, name=fn)
    wsvg(f'source/{fn}.svg', svg, 'Source art for ' + fn, alt)
    raster(f'source/{fn}.svg', f'{FV}/{fn}.png', w=px, h=px, use=use, alt=alt, opaque=opq)
# move master next to favicons with schoolos- name
shutil.copy(f'{B}/{FV}/app-icon-master-1024.png', f'{B}/{FV}/schoolos-app-icon-1024.png')
os.remove(f'{B}/{FV}/app-icon-master-1024.png')
REC[:] = [r for r in REC if r['path'] != f'{FV}/app-icon-master-1024.png']
rec(f'{FV}/schoolos-app-icon-1024.png', 'png', '1024x1024', 'source/app-icon-master-1024.svg',
    '1024 master app icon (store listings, source for all exports)', 'SchoolOS app icon')

# alt app icon from monogram
mg_alt = 'SchoolOS alternative app icon: white letter S and amber dot on a deep blue square'
mg_svg = svgdoc('0 0 1024 1024',
                f'<rect width="1024" height="1024" fill="{BLUE}"/><g transform="translate(192 192) scale(10)">'
                f'<path fill="{WHITE}" d="{MG_S}"/><path fill="{AMB_D}" d="{MG_DOT}"/></g>',
                'SchoolOS monogram app icon', mg_alt, 'appicon-mono')
wsvg('source/app-icon-monogram-1024.svg', mg_svg, 'Source for alt monogram app icon', mg_alt)
raster('source/app-icon-monogram-1024.svg', f'{FV}/schoolos-app-icon-monogram-1024.png', w=1024, h=1024,
       use='Optional alternative app icon using the S monogram', alt=mg_alt, opaque=True)

# safari pinned tab (monochrome, single path)
pin_alt = 'SchoolOS monochrome pinned tab icon: shield with open book cut out'
wsvg(f'{FV}/safari-pinned-tab.svg',
     svgdoc('0 0 64 64', f'<path fill="#000000" fill-rule="evenodd" d="{FSH}{FPL}{FPR}"/>',
            'SchoolOS pinned tab icon', pin_alt, 'pinned'), 'Safari pinned tab (mask-icon color #1E40AF)', pin_alt)

# mstile 150: white mono symbol on transparent; TileColor supplies the blue
ms_alt = 'SchoolOS Windows tile: white shield with open book cut out'
ms_svg = svgdoc('0 0 150 150', f'<g transform="translate(75 75) scale(1.75) translate(-32 -32)">'
                f'<path fill="{WHITE}" fill-rule="evenodd" d="{SH}{PL}{PR}{CK}"/></g>',
                'SchoolOS Windows tile', ms_alt, 'mstile')
wsvg('source/mstile-150x150.svg', ms_svg, 'Source for mstile', ms_alt)
raster('source/mstile-150x150.svg', f'{FV}/mstile-150x150.png', w=150, h=150,
       use='Windows tile (TileColor #1E40AF set in browserconfig.xml)', alt=ms_alt)

MANIFEST = {
    "name": "SchoolOS",
    "short_name": "SchoolOS",
    "description": "Run your whole school from one app: students, attendance, exams, results and fees.",
    "id": "/",
    "start_url": "/?source=pwa",
    "scope": "/",
    "display": "standalone",
    "theme_color": "#1E40AF",
    "background_color": "#F8FAFC",
    "lang": "en-NG",
    "categories": ["education", "productivity"],
    "icons": [
        {"src": "/brand/favicons/android-chrome-192x192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
        {"src": "/brand/favicons/android-chrome-512x512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
        {"src": "/brand/favicons/maskable-512x512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
    ],
}
open(f'{B}/{FV}/site.webmanifest', 'w').write(json.dumps(MANIFEST, indent=2) + '\n')
rec(f'{FV}/site.webmanifest', 'json', '-', '-', 'PWA manifest; generate name/short_name from the brand config constant per tenant', 'n/a')
BC = ('<?xml version="1.0" encoding="utf-8"?>\n<browserconfig>\n  <msapplication>\n    <tile>\n'
      '      <square150x150logo src="/brand/favicons/mstile-150x150.png"/>\n      <TileColor>#1E40AF</TileColor>\n'
      '    </tile>\n  </msapplication>\n</browserconfig>\n')
open(f'{B}/{FV}/browserconfig.xml', 'w').write(BC)
rec(f'{FV}/browserconfig.xml', 'xml', '-', '-', 'Windows/Edge legacy tile config', 'n/a')

# ======================================================================
# Shared: dashboard motif card, backgrounds
# ======================================================================
def dash_card():
    r = F['Regular']; sb = F['SemiBold']; bd = F['Bold']
    o = [f'<rect width="560" height="420" rx="20" fill="{WHITE}" stroke="{BORDER}" stroke-width="2"/>',
         f'<rect x="24" y="22" width="120" height="12" rx="6" fill="{BORDER}"/>',
         f'<rect x="440" y="16" width="96" height="24" rx="12" fill="#EFF6FF"/>',
         f'<circle cx="456" cy="28" r="4" fill="{AMB}"/>']
    kp = [('Students', '1,248'), ('Attendance', '96%'), ('Fees paid', '82%')]
    for i, (lab, val) in enumerate(kp):
        x = 24 + i * 176
        o.append(f'<rect x="{x}" y="58" width="160" height="84" rx="12" fill="{BG}" stroke="{BORDER}"/>')
        o.append(T(r, lab, 13, x + 16, 84, SLATE))
        o.append(T(bd, val, 28, x + 16, 124, NAVY))
    o.append(f'<rect x="24" y="162" width="336" height="236" rx="12" fill="{BG}" stroke="{BORDER}"/>')
    o.append(T(sb, 'Term results', 13, 42, 190, SLATE))
    hs = [90, 120, 104, 140, 126, 154, 134, 168]
    for i, h in enumerate(hs):
        c = BLUE if i == 7 else (SEC if i >= 5 else '#BFDBFE')
        o.append(f'<rect x="{42 + i * 38}" y="{374 - h}" width="26" height="{h}" rx="6" fill="{c}"/>')
    o.append(f'<rect x="376" y="162" width="160" height="236" rx="12" fill="{BG}" stroke="{BORDER}"/>')
    o.append(T(sb, 'Report cards', 13, 392, 190, SLATE))
    for i, (g, ok) in enumerate([('A1', True), ('B2', False), ('A1', True), ('B3', False)]):
        y = 204 + i * 46
        o.append(f'<circle cx="402" cy="{y + 14}" r="13" fill="{BORDER}"/>')
        o.append(f'<rect x="424" y="{y + 4}" width="50" height="8" rx="4" fill="#CBD5E1"/>')
        o.append(f'<rect x="424" y="{y + 18}" width="34" height="7" rx="3.5" fill="{BORDER}"/>')
        o.append(f'<rect x="484" y="{y + 4}" width="38" height="22" rx="11" fill="{BLUE if ok else BORDER}"/>')
        o.append(T(bd, g, 12, 503, y + 20, WHITE if ok else NAVY, anchor='middle'))
    return ''.join(o)


def bg_defs(uid):
    return (f'<linearGradient id="{uid}-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{NAVY}"/>'
            f'<stop offset="1" stop-color="{BLUE}"/></linearGradient>'
            f'<radialGradient id="{uid}-r" cx="0.85" cy="0.1" r="0.7"><stop offset="0" stop-color="{SEC}" stop-opacity="0.35"/>'
            f'<stop offset="1" stop-color="{SEC}" stop-opacity="0"/></radialGradient>'
            f'<pattern id="{uid}-p" width="48" height="48" patternUnits="userSpaceOnUse">'
            f'<path d="M48 0H0V48" fill="none" stroke="#FFFFFF" stroke-opacity="0.05" stroke-width="1"/></pattern>')


def bg_rects(uid, w, h):
    return (f'<rect width="{w}" height="{h}" fill="url(#{uid}-g)"/><rect width="{w}" height="{h}" fill="url(#{uid}-p)"/>'
            f'<rect width="{w}" height="{h}" fill="url(#{uid}-r)"/>')


def place(kind, v, x, y, height):
    w_, h_, body = {'primary': lockup_h, 'stacked': lockup_stacked}[kind](v)
    k = height / h_
    return f'<g transform="translate({n(x)} {n(y)}) scale({n(k)})">{body}</g>', w_ * k, h_ * k


TAGLINE = 'Your whole school, one calm app.'
HEAD = 'Run your whole school from one calm app.'
SUB = 'Admissions, attendance, CBT exams, results and fees in one place.'

# ======================================================================
# DELIVERABLE 3: SEO AND SOCIAL SHARING
# ======================================================================
SOC = 'social'


def share_card(name, w, h, square=False):
    sb, r = F['SemiBold'], F['Regular']
    b = [bg_rects(name, w, h)]
    if not square:
        m = 72
        lk, lw, lh = place('primary', 'dark', m, 64, 48)
        b.append(lk)
        b.append(f'<rect x="{m}" y="{h * 0.34:.0f}" width="56" height="6" rx="3" fill="{AMB_D}"/>')
        y = h * 0.34 + 62
        for ln in wrap(sb, HEAD, 48, 540):
            b.append(T(sb, ln, 48, m, y, WHITE))
            y += 56
        for ln in wrap(r, SUB, 22, 520):
            y += 6
            b.append(T(r, ln, 22, m, y + 20, BORDER))
            y += 26
        k = 1.1
        b.append(f'<g transform="translate(660 {n(h * 0.30)}) scale({k})">{dash_card()}</g>')
    else:
        m = 72
        lk, lw, lh = place('primary', 'dark', m, 72, 64)
        b.append(lk)
        b.append(f'<rect x="{m}" y="250" width="72" height="8" rx="4" fill="{AMB_D}"/>')
        y = 340
        for ln in wrap(sb, HEAD, 76, 930):
            b.append(T(sb, ln, 76, m, y, WHITE))
            y += 86
        for ln in wrap(r, SUB, 32, 900):
            b.append(T(r, ln, 32, m, y + 14, BORDER))
            y += 40
        k = 1.62
        b.append(f'<g transform="translate({m} 700) scale({k})">{dash_card()}</g>')
    alt = f'SchoolOS share image: logo, the line "{HEAD}" and a dashboard preview with attendance and results'
    return svgdoc(f'0 0 {w} {h}', ''.join(b), 'SchoolOS share image', alt, name, (w, h), bg_defs(name)), alt


for nm, w, h, sq, use in [
    ('og-image', 1200, 630, False, 'Open Graph (og:image), Facebook, Slack, Discord'),
    ('twitter-card', 1200, 600, False, 'twitter:image, summary_large_image'),
    ('linkedin-share', 1200, 627, False, 'LinkedIn link preview'),
    ('whatsapp-telegram-1080', 1080, 1080, True, 'WhatsApp / Telegram square share'),
]:
    svg, alt = share_card(nm, w, h, sq)
    wsvg(f'{SOC}/{nm}.svg', svg, use, alt)
    raster(f'{SOC}/{nm}.svg', f'{SOC}/{nm}.png', w=w, h=h, use=use, alt=alt, opaque=True)

# reusable OG template (live text, editable) with guides layer
tid = 'ogt'
ogt = [bg_rects(tid, 1200, 630)]
lk, _, _ = place('primary', 'dark', 72, 64, 48)
ogt.append(f'<g id="logo-slot">{lk}</g>')
ogt.append(f'<rect id="accent" x="72" y="214" width="56" height="6" rx="3" fill="{AMB_D}"/>')
FF = "font-family=\"'Fira Sans', Inter, Arial, sans-serif\""
ogt.append(f'<text id="headline" x="72" y="276" {FF} font-size="48" font-weight="600" fill="#FFFFFF">'
           f'<tspan x="72" dy="0">Headline line one</tspan><tspan x="72" dy="56">Headline line two</tspan>'
           f'<tspan x="72" dy="56">Headline line three</tspan></text>')
ogt.append(f'<text id="subline" x="72" y="470" {FF} font-size="22" fill="{BORDER}">'
           f'<tspan x="72" dy="0">Supporting line, max two lines</tspan><tspan x="72" dy="30">at 22 px, 520 px wide</tspan></text>')
ogt.append(f'<g id="dashboard-motif" transform="translate(660 189) scale(1.1)">{dash_card()}</g>')
ogt.append('<g id="guides" display="none" fill="none" stroke="#F59E0B" stroke-width="2" stroke-dasharray="8 6">'
           '<rect x="72" y="48" width="1056" height="534"/><rect x="72" y="64" width="260" height="48"/>'
           '<rect x="72" y="214" width="540" height="300"/><rect x="660" y="189" width="616" height="462"/></g>')
wsvg(f'{SOC}/og-template.svg', svgdoc('0 0 1200 630', ''.join(ogt), 'SchoolOS Open Graph template',
     'Editable template: background, logo slot at 72,64, text area 72,214 to 612,514, dashboard motif at right. '
     'Set display on the guides group to see safe margins.', tid, (1200, 630), bg_defs(tid)),
     'Reusable OG template, live text (needs Fira Sans or fallback); toggle #guides to show margins',
     'SchoolOS Open Graph template')

# ======================================================================
# DELIVERABLE 4: SOCIAL MEDIA KIT
# ======================================================================
av_svg, av_alt = app_icon_svg(400, 8.6, name='avatar')  # shield ~56*8.6=482 of 1024 => 47% height, inside 70% circle
wsvg('source/social-avatar.svg', av_svg, 'Source for all profile avatars', av_alt)
AVT = [('x-twitter', 400), ('linkedin', 400), ('facebook', 400), ('instagram', 400),
       ('whatsapp-business', 400), ('youtube', 800)]
for p, s in AVT:
    raster('source/social-avatar.svg', f'{SOC}/avatar-{p}-{s}.png', w=s, h=s,
           use=f'{p} profile image, {s}x{s}; platform crops to a circle, art sits in central 70%',
           alt='SchoolOS avatar: white shield with open book and amber check on deep blue', opaque=True)


def banner(name, w, h, safe, cx, cy, mode, lh, tsz, use):
    sb = F['SemiBold']
    uid = name
    b = [bg_rects(uid, w, h)]
    # faint oversized symbol bleeding off the right edge
    big = h * 1.5
    b.append(f'<g opacity="0.07">{sym_g("mono-white", w - big * 0.62, (h - big) / 2, big / 56)}</g>')
    lk, lw, lhh = place('primary', 'dark', 0, 0, lh)
    if mode == 'stack':
        tw = sb.adv(TAGLINE, tsz)
        g1 = lh * 0.22
        total_h = lhh + g1 + 4 + tsz * 1.45
        top = cy - total_h / 2
        b.append(f'<g transform="translate({n(cx - lw / 2)} {n(top)})">{lk}</g>')
        ry = top + lhh + g1
        b.append(f'<rect x="{n(cx - 28)}" y="{n(ry)}" width="56" height="4" rx="2" fill="{AMB_D}"/>')
        b.append(T(sb, TAGLINE, tsz, cx - tw / 2, ry + 4 + tsz * 1.2, BORDER))
    else:
        tw = sb.adv(TAGLINE, tsz)
        gap = 28
        total = lw + gap + 2 + gap + tw
        x0 = cx - total / 2
        b.append(f'<g transform="translate({n(x0)} {n(cy - lhh / 2)})">{lk}</g>')
        b.append(f'<rect x="{n(x0 + lw + gap)}" y="{n(cy - lh * 0.4)}" width="2" height="{n(lh * 0.8)}" fill="{AMB_D}"/>')
        b.append(T(sb, TAGLINE, tsz, x0 + lw + gap + 2 + gap, cy + tsz * 0.35, BORDER))
    alt = f'SchoolOS banner: logo and the line "{TAGLINE}" on a deep blue background'
    return svgdoc(f'0 0 {w} {h}', ''.join(b), f'SchoolOS {name}', alt, name, (w, h), bg_defs(uid)), alt


BANNERS = [
    ('youtube-banner-2560x1440', 2560, 1440, (507, 508, 1546, 423), 1280, 720, 'stack', 190, 56,
     'YouTube channel art; TV shows whole image, desktop crops to 2560x423, mobile to 1546x423'),
    ('x-header-1500x500', 1500, 500, (120, 80, 1260, 340), 820, 235, 'stack', 108, 30,
     'X/Twitter header; avatar overlaps bottom-left, content centered right of it'),
    ('linkedin-company-banner-1128x191', 1128, 191, (300, 20, 800, 151), 700, 95, 'row', 62, 22,
     'LinkedIn company page banner; logo overlaps left ~270px'),
    ('facebook-cover-820x312', 820, 312, (90, 0, 640, 312), 410, 156, 'stack', 76, 22,
     'Facebook page cover; mobile crops to central 640x312'),
]
for nm, w, h, safe, cx, cy, mode, lh, tsz, use in BANNERS:
    svg, alt = banner(nm, w, h, safe, cx, cy, mode, lh, tsz, use)
    wsvg(f'{SOC}/{nm}.svg', svg, use, alt)
    raster(f'{SOC}/{nm}.svg', f'{SOC}/{nm}.png', w=w, h=h, use=use, alt=alt, opaque=True)

# ======================================================================
# DELIVERABLE 5: IN-PRODUCT SURFACES
# ======================================================================
PRD = 'product'
for v in ('light', 'dark'):
    w_, h_, body = lockup_h(v)
    nm = f'schoolos-app-header-{v}'
    alt = f'SchoolOS logo for the app header and sidebar ({VAR_TXT[v]})'
    wsvg(f'{PRD}/{nm}.svg', svgdoc(f'0 0 {n(w_)} {n(h_)}', body, 'SchoolOS app header logo', alt, nm),
         'Sidebar/header logo, render at 28 to 36 px tall', alt)
    nm = f'schoolos-sidebar-collapsed-{v}'
    alt = f'SchoolOS symbol for a collapsed sidebar ({VAR_TXT[v]})'
    wsvg(f'{PRD}/{nm}.svg', svgdoc(SYM_VB, sym_body(v), 'SchoolOS symbol', alt, nm), 'Collapsed sidebar, 28 to 32 px', alt)

    ring = BORDER if v == 'light' else NAVY
    glow = BORDER if v == 'light' else NAVY
    ad = AMB if v == 'light' else AMB_D
    a = math.radians(-40)
    ax, ay = 160 + 118 * math.cos(a), 160 + 118 * math.sin(a)
    hero = (f'<circle cx="160" cy="160" r="140" fill="url(#hero{v}-r)"/>'
            f'<circle cx="160" cy="160" r="150" fill="none" stroke="{ring}" stroke-width="1.5"/>'
            f'<circle cx="160" cy="160" r="118" fill="none" stroke="{ring}" stroke-width="1.5" stroke-dasharray="3 7" stroke-linecap="round"/>'
            f'<circle cx="{n(ax)}" cy="{n(ay)}" r="6" fill="{ad}"/>'
            f'<g transform="translate(160 160) scale(2.9) translate(-32 -32)">{sym_body(v)}</g>')
    hd = (f'<radialGradient id="hero{v}-r"><stop offset="0" stop-color="{glow}" stop-opacity="{0.9 if v == "light" else 0.55}"/>'
          f'<stop offset="1" stop-color="{glow}" stop-opacity="0"/></radialGradient>')
    nm = f'login-hero-mark-{v}'
    alt = f'SchoolOS login hero: large shield symbol inside soft concentric rings with one amber dot ({VAR_TXT[v]})'
    wsvg(f'{PRD}/{nm}.svg', svgdoc('0 0 320 320', hero, 'SchoolOS login hero mark', alt, nm, defs=hd),
         'Login page hero, 200 to 320 px', alt)

    rc = BORDER if v == 'light' else NAVY
    ac = BLUE if v == 'light' else SEC
    spl = (f'<circle cx="80" cy="80" r="70" fill="none" stroke="{rc}" stroke-width="5"/>'
           f'<g><circle cx="80" cy="80" r="70" fill="none" stroke="{ac}" stroke-width="5" stroke-linecap="round" stroke-dasharray="110 330"/>'
           f'<animateTransform attributeName="transform" type="rotate" from="0 80 80" to="360 80 80" dur="1.1s" repeatCount="indefinite"/></g>'
           f'<g transform="translate(80 80) scale(1.25) translate(-32 -32)">{sym_body(v)}</g>')
    nm = f'splash-mark-{v}'
    alt = f'SchoolOS loading mark: shield symbol inside a spinning ring ({VAR_TXT[v]})'
    wsvg(f'{PRD}/{nm}.svg', svgdoc('0 0 160 160', spl, 'SchoolOS loading', alt, nm),
         'Splash and loading screen (animated). Use the static file when prefers-reduced-motion is set', alt)
    nm = f'splash-mark-static-{v}'
    st = spl.replace('<animateTransform attributeName="transform" type="rotate" from="0 80 80" to="360 80 80" dur="1.1s" repeatCount="indefinite"/>', '')
    wsvg(f'{PRD}/{nm}.svg', svgdoc('0 0 160 160', st, 'SchoolOS loading, static', alt, nm),
         'Reduced-motion fallback for the splash mark', alt)

    # empty state + 404
    sc = SEC
    fill = '#EFF6FF' if v == 'light' else '#172554'
    pg = BLUE_D if v == 'light' else '#93C5FD'
    pf = WHITE if v == 'light' else '#0F172A'
    base = (f'<g transform="translate(26 6) scale(2.2) translate(-9 -4)">'
            f'<path fill="{fill}" stroke="{sc}" stroke-width="1" stroke-dasharray="3 2.4" stroke-linejoin="round" d="{SH}"/>')
    empty = (base + f'<path fill="{pf}" stroke="{pg}" stroke-width="1.1" stroke-linejoin="round" d="{PL}{PR}"/>'
             f'<circle cx="50" cy="12" r="2.6" fill="{ad}"/></g>')
    nm = f'empty-state-mark-{v}'
    alt = f'Empty state illustration: dashed shield outline holding an empty open book, with an amber dot ({VAR_TXT[v]})'
    wsvg(f'{PRD}/{nm}.svg', svgdoc('0 0 152 144', empty, 'Nothing here yet', alt, nm), 'Empty tables, lists and inboxes', alt)
    e404 = (base + f'<path fill="{pf}" stroke="{pg}" stroke-width="1.1" stroke-linejoin="round" d="{PL}"/>'
            f'<path fill="none" stroke="{pg}" stroke-width="1.1" stroke-dasharray="2.5 2" stroke-linejoin="round" '
            f'transform="translate(5 7) rotate(9 40 30)" d="{PR}"/>'
            f'<circle cx="50" cy="12" r="2.6" fill="{ad}"/></g>')
    nm = f'not-found-404-mark-{v}'
    alt = f'404 illustration: dashed shield outline with one book page in place and the other page drifting away ({VAR_TXT[v]})'
    wsvg(f'{PRD}/{nm}.svg', svgdoc('0 0 152 144', e404, 'Page not found', alt, nm), '404 and access-error pages', alt)

# CBT exam-room badge
r_, sb_, bd_ = F['Regular'], F['SemiBold'], F['Bold']
for v in ('dark', 'light'):
    if v == 'dark':
        bgc, stc, tc, sc2, symv = NAVY, 'none', WHITE, BORDER, 'mono-white'
    else:
        bgc, stc, tc, sc2, symv = WHITE, NAVY, NAVY, SLATE, 'mono-blue'
    bdg = (f'<rect x="1" y="1" width="186" height="42" rx="10" fill="{bgc}" stroke="{stc if v == "light" else "none"}" stroke-width="2"/>'
           + sym_g(symv, 13, 8, 0.5) + T(bd_, 'CBT', 17, 52, 21, tc) + T(sb_, 'EXAM ROOM', 9.5, 52, 35, sc2, track=1.4)
           + f'<circle cx="166" cy="22" r="8" fill="{AMB_D}" fill-opacity="0.3"/><circle cx="166" cy="22" r="4.5" fill="{AMB_D}"/>')
    nm = f'cbt-exam-badge-{v}'
    alt = 'Badge reading CBT Exam Room with the SchoolOS shield and an amber secure-session dot'
    wsvg(f'{PRD}/{nm}.svg', svgdoc('0 0 188 44', bdg, 'CBT exam room badge', alt, nm),
         'Shown in the exam-room header so students and invigilators know the secure environment is active', alt)

# school crest placeholder (deliberately not the brand mark)
cr = (f'<circle cx="48" cy="48" r="46" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="2"/>'
      f'<circle cx="48" cy="48" r="38.5" fill="none" stroke="#CBD5E1" stroke-width="1.2" stroke-dasharray="2 4" stroke-linecap="round"/>'
      f'<g fill="#94A3B8"><path d="M48 21L71 36H25Z"/><rect x="29" y="39.5" width="6" height="22" rx="1"/>'
      f'<rect x="40" y="39.5" width="6" height="22" rx="1"/><rect x="51" y="39.5" width="6" height="22" rx="1"/>'
      f'<rect x="62" y="39.5" width="6" height="22" rx="1"/><rect x="24" y="64" width="48" height="4.5" rx="1"/>'
      f'<rect x="20" y="70.5" width="56" height="4" rx="1"/></g>')
alt = 'Neutral grey school crest placeholder: a simple building with four columns inside a circular seal'
wsvg(f'{PRD}/school-crest-placeholder.svg', svgdoc('0 0 96 96', cr, 'School crest placeholder', alt, 'crest'),
     'Fallback for tenant schools without an uploaded logo (SaaS mode). Never shows SchoolOS branding', alt)
cr2 = cr.replace('#F1F5F9', 'none').replace('#CBD5E1', 'currentColor').replace('#94A3B8', 'currentColor')
wsvg(f'{PRD}/school-crest-placeholder-currentcolor.svg', svgdoc('0 0 96 96', cr2, 'School crest placeholder', alt, 'crest2'),
     'Same placeholder, themable via CSS color', alt)

# email header and fallback
em_lk, em_w, em_h = place('primary', 'light', 32, 26, 44)
em = (f'<rect width="600" height="96" fill="{WHITE}"/>{em_lk}'
      f'<rect y="92" width="600" height="4" fill="{BLUE}"/><rect y="92" width="64" height="4" fill="{AMB}"/>')
alt = 'SchoolOS email header: logo on white with a blue rule and a short amber segment'
wsvg(f'{PRD}/email/email-header-600.svg', svgdoc('0 0 600 96', em, 'SchoolOS email header', alt, 'email', (600, 96)),
     'Email header, 600 px wide', alt)
raster(f'{PRD}/email/email-header-600.svg', f'{PRD}/email/email-header-600@1x.png', w=600, h=96,
       use='Email header at 600x96 (white background, flattened)', alt=alt, opaque=True)
raster(f'{PRD}/email/email-header-600.svg', f'{PRD}/email/email-header-600@2x.png', w=1200, h=192,
       use='Email header retina; display at width="600"', alt=alt, opaque=True)
open(f'{B}/{PRD}/email/email-header-snippet.html', 'w').write(
    '<!-- Primary: image header. Always set width, height, alt and block display. -->\n'
    '<img src="https://YOUR-DOMAIN/brand/product/email/email-header-600@2x.png" width="600" height="96" alt="SchoolOS" '
    'style="display:block;border:0;outline:none;text-decoration:none;width:100%;max-width:600px;height:auto;'
    'font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:700;color:#1E3A8A;">\n\n'
    '<!-- Fallback text logo (use when images are blocked, or instead of the image) -->\n'
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
    '<td style="padding:16px 0;font-family:\'Fira Sans\',Arial,Helvetica,sans-serif;font-size:24px;line-height:28px;'
    'font-weight:700;color:#1E3A8A;letter-spacing:-0.2px;">School<span style="color:#2563EB;">OS</span></td></tr></table>\n')
rec(f'{PRD}/email/email-header-snippet.html', 'html', '-', '-', 'Email image header plus fallback text logo', 'n/a')

# ======================================================================
# PRINT: report card header, footer, watermark; invoice
# ======================================================================
PRT = 'print'
hd = (T(sb_, 'TERMLY REPORT CARD', 22, 397, 40, BLACK, track=4.4, anchor='middle')
      + f'<rect x="40" y="62" width="714" height="2" fill="{BLACK}"/><rect x="40" y="68" width="714" height="0.75" fill="{BLACK}"/>')
alt = 'Report card header: title Termly Report Card centered above a thick and a thin black rule; space left for the school crest and name'
wsvg(f'{PRT}/report-card-header-mono.svg', svgdoc('0 0 794 80', hd, 'Report card header', alt, 'rch', (794, 80)),
     'A4 report card top band (794 px = 210 mm at 96 dpi). Place the school crest and name above it', alt)
lk, lw, lh = place('primary', 'mono-black', 0, 0, 18)
fx = 794 - 40 - lw
ft = (f'<rect x="40" y="6" width="714" height="0.75" fill="{BLACK}"/>'
      + T(r_, 'Powered by', 9, fx - 8, 28, BLACK, anchor='end') + f'<g transform="translate({n(fx)} 14)">{lk}</g>')
alt = 'Report card footer: thin black rule with the words Powered by and the SchoolOS logo in black, right aligned'
wsvg(f'{PRT}/report-card-footer-mono.svg', svgdoc('0 0 794 40', ft, 'Report card footer', alt, 'rcf', (794, 40)),
     'A4 report card footer credit, pure black, print safe', alt)
wm_ = f'<g opacity="0.06" transform="translate(300 350) scale(9) translate(-32 -32)">{sym_body("mono-black")}</g>'
alt = 'Report card watermark: very light black SchoolOS shield symbol, centered'
wsvg(f'{PRT}/report-card-watermark-mono.svg', svgdoc('0 0 600 700', wm_, 'Report card watermark', alt, 'rcw'),
     'Centered page watermark at 6% black; raise to 8% for photocopy-heavy schools', alt)
for v, ink, rule in (('color', None, None), ('mono', None, None)):
    lv = 'light' if v == 'color' else 'mono-black'
    lk, lw, lh = place('primary', lv, 40, 8, 40)
    if v == 'color':
        rl = f'<rect x="40" y="60" width="714" height="2" fill="{BORDER}"/><rect x="40" y="60" width="48" height="2" fill="{AMB}"/>'
    else:
        rl = f'<rect x="40" y="60" width="714" height="0.75" fill="{BLACK}"/>'
    alt = f'Invoice and receipt header: SchoolOS logo at left with a thin rule ({"color" if v == "color" else "black one color"})'
    d = PRD if v == 'color' else PRT
    wsvg(f'{d}/invoice-header-{v}.svg', svgdoc('0 0 794 64', lk + rl, 'Invoice header', alt, f'inv{v}', (794, 64)),
         'Invoice or receipt top band, A4 width', alt)

# ======================================================================
# DELIVERABLE 3b: head snippet, SEO copy
# ======================================================================
HEADSNIP = '''<!-- SchoolOS head snippet. Replace https://schoolos.example with the production origin.
     Brand name is a config constant: render {{BRAND_NAME}} wherever "SchoolOS" appears. -->
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">

<title>SchoolOS: School Management Software for Nigerian Schools</title>
<meta name="description" content="Run admissions, attendance, CBT exams, results and school fees from one app. Built in Nigeria for schools that want calm, accurate administration.">
<link rel="canonical" href="https://schoolos.example/">

<!-- Favicons and app icons -->
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/brand/favicons/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/brand/favicons/favicon-32x32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/brand/favicons/favicon-16x16.png" type="image/png" sizes="16x16">
<link rel="apple-touch-icon" href="/brand/favicons/apple-touch-icon.png" sizes="180x180">
<link rel="manifest" href="/brand/favicons/site.webmanifest">
<link rel="mask-icon" href="/brand/favicons/safari-pinned-tab.svg" color="#1E40AF">
<meta name="msapplication-config" content="/brand/favicons/browserconfig.xml">
<meta name="msapplication-TileColor" content="#1E40AF">
<meta name="theme-color" content="#1E40AF" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#2563EB" media="(prefers-color-scheme: dark)">

<!-- Open Graph -->
<meta property="og:type" content="website">
<meta property="og:site_name" content="SchoolOS">
<meta property="og:locale" content="en_NG">
<meta property="og:title" content="SchoolOS: School Management Software for Nigerian Schools">
<meta property="og:description" content="Run admissions, attendance, CBT exams, results and school fees from one app.">
<meta property="og:url" content="https://schoolos.example/">
<meta property="og:image" content="https://schoolos.example/brand/social/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="SchoolOS logo, the line Run your whole school from one calm app, and a dashboard preview">

<!-- Twitter / X -->
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="SchoolOS: School Management Software for Nigerian Schools">
<meta name="twitter:description" content="Run admissions, attendance, CBT exams, results and school fees from one app.">
<meta name="twitter:image" content="https://schoolos.example/brand/social/twitter-card.png">
<meta name="twitter:image:alt" content="SchoolOS logo, the line Run your whole school from one calm app, and a dashboard preview">

<!-- Structured data -->
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://schoolos.example/#org",
      "name": "SchoolOS",
      "url": "https://schoolos.example/",
      "logo": "https://schoolos.example/brand/favicons/android-chrome-512x512.png",
      "areaServed": "NG",
      "sameAs": []
    },
    {
      "@type": "SoftwareApplication",
      "@id": "https://schoolos.example/#app",
      "name": "SchoolOS",
      "applicationCategory": "EducationalApplication",
      "operatingSystem": "Web, Progressive Web App",
      "description": "School management system for admissions, attendance, continuous assessment, CBT exams, results, report cards and fees.",
      "image": "https://schoolos.example/brand/social/og-image.png",
      "publisher": { "@id": "https://schoolos.example/#org" },
      "inLanguage": "en-NG"
    }
  ]
}
</script>
'''
open(f'{B}/head-snippet.html', 'w').write(HEADSNIP)
rec('head-snippet.html', 'html', '-', '-', 'Complete <head> block for the marketing site', 'n/a')
SEO = '''# SEO copy (title <= 60 chars, description <= 155 chars)

| Page | Title | Meta description | Robots |
|---|---|---|---|
| Marketing home | SchoolOS: School Management Software for Nigerian Schools | Run admissions, attendance, CBT exams, results and school fees from one app. Built in Nigeria for schools that want calm, accurate administration. | index, follow |
| Home / login | Sign in | SchoolOS | Sign in to SchoolOS to manage students, attendance, exams, results and fees for your school in one secure place. | noindex, follow |
| Student portal | Student Portal | SchoolOS | See your timetable, continuous assessment scores, CBT exams, results and fee status in your school's SchoolOS student portal. | noindex, nofollow |

In SaaS mode, tenant pages should use "{School name} | {BRAND_NAME}" and the tenant crest as the og:image when one exists.
'''
open(f'{B}/seo-copy.md', 'w').write(SEO)
rec('seo-copy.md', 'md', '-', '-', 'Page titles and meta descriptions', 'n/a')
for ln in SEO.splitlines():
    if ln.startswith('| ') and 'Title' not in ln and '---' not in ln:
        c = [x.strip() for x in ln.strip('|').split('|')]
        assert len(c[1]) <= 60 + 1 and len(c[2]) <= 160, (c[1], len(c[1]), len(c[2]))

# ======================================================================
# source files, preview, guidelines, README, index
# ======================================================================
shutil.copy(__file__, f'{B}/source/build_brand.py')
rec('source/build_brand.py', 'py', '-', '-', 'Regenerates every asset (needs Python, Pillow, fontTools, rsvg-convert, Fira Sans)', 'n/a')
open(f'{B}/source/FONT-NOTE.txt', 'w').write(
    'Wordmark and social text are outlined from Fira Sans (Carlo Giordano, Mozilla, bBox Type), SIL Open Font License 1.1.\n'
    'Outlining is permitted by the OFL. Letter-spacing and weights (School SemiBold, OS Bold) were set for this lockup.\n'
    'Replace with a hand-drawn alphabet if the name changes and a permanent brand is commissioned.\n')
rec('source/FONT-NOTE.txt', 'txt', '-', '-', 'Font licence note', 'n/a')

GUIDE = '''# SchoolOS brand guidelines (v1)

**Idea.** A shield (trust, protected records, fees and results you can rely on) holding an open book (learning, the register),
with a small amber check beneath it (verified, marked, paid). Blue carries the brand; amber is a single highlight.

## Lockups: which to use
| Lockup | Use it for |
|---|---|
| Primary (horizontal) | Default: app header, website nav, documents, email |
| Stacked | Centered or square spaces: login card, splash, covers, slides |
| Symbol | Avatars, tight UI, loading states. At 24 px and below use the favicon symbol |
| Wordmark | Text-only lines, footers, partner credits |
| Monogram (S.) | Alternative app icon, small round avatars, badges |

The symbol and wordmark are separate files and positions are not hard-coded into the app: if the product is renamed,
swap the wordmark and the config constant, keep the symbol.

## Clear space
Keep a margin of **x** on every side, where x = the cap height of the wordmark (0.43 of the symbol height; for the
symbol alone, x = 1/4 of its height). Nothing else (text, edges, other logos) enters that margin.

## Minimum sizes
| Asset | Digital | Print |
|---|---|---|
| Primary lockup | 20 px tall (about 80 px wide) | 8 mm tall |
| Stacked | 56 px tall | 20 mm tall |
| Symbol | 24 px (favicon symbol below that, down to 16 px) | 6 mm |
| Wordmark | 14 px tall | 5 mm |
| Monogram | 24 px | 6 mm |

## Color
| Role | Value | Notes |
|---|---|---|
| Primary blue | #1E40AF (dark mode #2563EB) | Shield, dominant brand color |
| Secondary blue | #3B82F6 | "OS" on dark backgrounds, accents |
| Amber | #D97706 (dark mode #F59E0B) | Check mark and one small highlight only |
| Navy text | #1E3A8A | "School" in the wordmark on light backgrounds |
| One color | blue, white or black | The check and book become cut-outs. Use `currentColor` in UI |

On dark backgrounds use the dark lockup. On a photo or busy image use the white one-color version.

## Do
- Use the supplied files; scale proportionally.
- Use the one-color versions on #1E40AF or photographic backgrounds.
- Keep amber to the check mark. Never add a second amber element next to the logo.
- Use the favicon symbol for anything under 24 px.

## Do not
- Stretch, rotate, outline, add shadows or gradients to the logo.
- Recolor the shield, put the light logo on a dark background, or place it on a background that gives less than 3:1 contrast.
- Retype the wordmark in a live font, or rearrange symbol and wordmark spacing.
- Add taglines, flags, religious symbols or mascots to the lockup.
- Use the SchoolOS mark as a school crest. Tenant schools use their own logo or the neutral crest placeholder.

## Accessibility
Every SVG carries a title and description and `role="img"`. In HTML use meaningful alt text on logos that act as links
("SchoolOS home") and `alt=""` for decorative repeats. Alt text for each file is in `brand-index.json`.
'''
open(f'{B}/BRAND-GUIDELINES.md', 'w').write(GUIDE)
rec('BRAND-GUIDELINES.md', 'md', '-', '-', 'Clear space, minimum sizes, color, do and do not', 'n/a')

# contact sheet
cells = []
for v, bgc in [('light', '#FFFFFF'), ('dark', '#0F172A'), ('mono-white', BLUE), ('mono-black', '#E2E8F0')]:
    cells.append(f'<div class="c" style="background:{bgc}"><img src="logo/schoolos-primary-{v}.svg" height="48" alt="SchoolOS primary logo, {v}">'
                 f'<img src="logo/schoolos-stacked-{v}.svg" height="96" alt="SchoolOS stacked logo, {v}">'
                 f'<img src="logo/schoolos-symbol-{v}.svg" height="64" alt="SchoolOS symbol, {v}">'
                 f'<img src="logo/schoolos-monogram-{v}.svg" height="64" alt="SchoolOS monogram, {v}"></div>')
fav = ''.join(f'<img src="favicons/favicon-{s}x{s}.png" width="{s}" height="{s}" alt="favicon {s}px" style="margin:8px;image-rendering:pixelated;zoom:{max(1, 64 // s)}">' for s in (16, 32, 48))
open(f'{B}/preview.html', 'w').write(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SchoolOS brand preview</title>'
    '<style>body{font:15px/1.5 "Fira Sans",Arial,sans-serif;margin:24px;background:#F8FAFC;color:#1E3A8A}.c{display:flex;gap:32px;align-items:center;'
    'padding:24px;border:1px solid #DBEAFE;border-radius:12px;margin:12px 0;flex-wrap:wrap}h2{margin-top:32px}img{max-width:100%}</style>'
    '<h1>SchoolOS brand preview</h1><h2>Logos</h2>' + ''.join(cells) +
    f'<h2>Favicons</h2><div class="c" style="background:#fff">{fav}<img src="favicons/android-chrome-192x192.png" width="96" alt="android icon">'
    '<img src="favicons/maskable-512x512.png" width="96" alt="maskable icon"></div>'
    '<h2>Social</h2><div class="c" style="background:#fff"><img src="social/og-image.png" width="480" alt="og image">'
    '<img src="social/whatsapp-telegram-1080.png" width="240" alt="square share"></div>')
rec('preview.html', 'html', '-', '-', 'Contact sheet to eyeball the library in a browser', 'n/a')

# index json + README
idx = {'brand': 'SchoolOS', 'version': '1.0.0', 'tokens': dict(primary=BLUE, primary_dark=BLUE_D, secondary=SEC, amber=AMB,
       amber_dark=AMB_D, background=BG, text=NAVY, border=BORDER), 'assets': REC}
open(f'{B}/brand-index.json', 'w').write(json.dumps(idx, indent=1) + '\n')
rec('brand-index.json', 'json', '-', '-', 'Machine-readable index with alt text for every asset', 'n/a')

secs = [('logo', 'logo/', 'Logo system'), ('favicons', 'favicons/', 'Favicons and PWA'), ('social', 'social/', 'SEO and social'),
        ('product', 'product/', 'In-product'), ('print', 'print/', 'Print'), ('source', 'source/', 'Source')]
rd = ['# SchoolOS brand library v1', '',
      'Copy `public/brand/` into your web `public/` folder and copy `favicon.ico` to the site root (`/favicon.ico`).',
      'Naming: kebab-case, `schoolos-<asset>-<variant>.<ext>`, rasters add `@2x` or `@3x`. Version is in `brand-index.json`; ',
      'bump the folder to `/brand/v2/` on rebrand so cached assets never mix.', '',
      'Variants: `light` (for light backgrounds), `dark` (for dark backgrounds), `mono-blue`, `mono-white`, `mono-black`, `currentcolor` (SVG only).', '',
      'Regenerate everything with `source/build_brand.py`.', '']
rest = [r for r in REC if '/' in r['path']]
for key, pre, title in secs:
    rows = [r for r in REC if r['path'].startswith(pre)]
    if not rows:
        continue
    rd += [f'## {title} (`public/brand/{pre}`)', '', '| File | Size | Used for |', '|---|---|---|']
    for r in rows:
        rd.append(f"| `{r['path'][len(pre):]}` | {r['size']} | {r['use']} |")
    rd.append('')
rd += ['## Root files', '', '| File | Used for |', '|---|---|']
for r in REC:
    if '/' not in r['path']:
        rd.append(f"| `{r['path']}` | {r['use']} |")
open(f'{B}/README.md', 'w').write('\n'.join(rd) + '\n')
shutil.copy(f'{B}/favicons/favicon.ico', f'{ROOT}/public/favicon.ico')

# zip
zp = '/home/claude/out/schoolos-brand-v1.zip'
if os.path.exists(zp):
    os.remove(zp)
with zipfile.ZipFile(zp, 'w', zipfile.ZIP_DEFLATED) as z:
    for dp, _, fs in os.walk(ROOT):
        for f in fs:
            full = os.path.join(dp, f)
            z.write(full, os.path.relpath(full, '/home/claude/out'))
print('assets recorded:', len(REC))
print('zip bytes:', os.path.getsize(zp))
