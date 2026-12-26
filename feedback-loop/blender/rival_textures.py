"""Paints the rival's pixel textures. Run by build_rival.py. Every colour is a hard pixel: no smoothing."""
from PIL import Image, ImageDraw
import os, random

HAIR, HAIR_D, HAIR_L = (164, 122, 255), (108, 70, 214), (226, 208, 255)
SKIN, SKIN_D, BLUSH = (250, 238, 246), (222, 200, 232), (222, 164, 236)
COAT, COAT_D, INK, COBALT, WHITE = (232, 234, 255), (184, 188, 240), (18, 18, 46), (52, 72, 232), (255, 255, 255)
MOUTH, MOUTH_D = (168, 74, 190), (92, 34, 128)

# tile name -> x, y, width, height in the 256 x 128 colour sheet
TILES = {'lock': (0, 0, 32, 64), 'tail': (32, 0, 32, 64), 'cap': (64, 0, 64, 64), 'coat': (128, 0, 128, 64), 'sleeve': (0, 64, 64, 64), 'leg': (64, 64, 32, 64), 'boot': (96, 64, 32, 64),
         'skin': (128, 64, 16, 16), 'ink': (144, 64, 16, 16), 'violet': (160, 64, 16, 16), 'pale': (176, 64, 16, 16), 'hairdark': (128, 80, 16, 16), 'cobalt': (144, 80, 16, 16), 'cup': (192, 64, 32, 32), 'horn': (224, 64, 32, 64)}

def star(d, x, y, r, c):
    for k in range(-r, r + 1):
        w = max(0, (r - abs(k)) // 3)
        d.line((x - w, y + k, x + w, y + k), c); d.line((x + k, y - w, x + k, y + w), c)

def zigzag(d, x, y, c, n=3, s=3):
    pts = [(x + k * s, y + (0 if k % 2 else s + 1)) for k in range(n + 2)]
    d.line(pts, c, 1)

def sheet():
    random.seed(4); im = Image.new('RGB', (256, 128), SKIN); d = ImageDraw.Draw(im)
    def tile(n, c): x, y, w, h = TILES[n]; d.rectangle((x, y, x + w - 1, y + h - 1), c); return x, y, w, h
    for n, c in (('skin', SKIN), ('ink', INK), ('violet', HAIR), ('pale', COAT), ('hairdark', HAIR_D), ('cobalt', COBALT)): tile(n, c)
    # jacket wrapped round the body: the zip is in the middle, the back is split across both ends
    x, y, w, h = tile('coat', COAT); m = x + w // 2
    d.rectangle((x, y + h - 9, x + w - 1, y + h - 1), INK); d.rectangle((x, y + h - 12, x + w - 1, y + h - 11), HAIR)
    for s in (m - 34, m + 25): d.rectangle((s, y, s + 8, y + h - 13), COBALT); d.line((s - 1, y, s - 1, y + h - 13), INK); d.line((s + 9, y, s + 9, y + h - 13), INK)
    d.rectangle((m - 1, y, m + 1, y + h - 1), INK); d.rectangle((m - 1, y + 20, m + 1, y + 24), HAIR)
    for px in (m - 19, m + 8): d.rectangle((px, y + 36, px + 11, y + 37), INK)
    star(d, m + 13, y + 22, 6, INK); d.rectangle((m - 19, y + 18, m - 8, y + 20), COAT_D); d.rectangle((m - 19, y + 22, m - 11, y + 24), COAT_D)
    for c in (x, x + w - 1): star(d, c, y + 26, 18, INK); star(d, c, y + 26, 7, HAIR)
    # one lock of hair: root at the top, tip at the bottom
    for n in ('lock', 'tail'):
        x, y, w, h = tile(n, HAIR)
        d.polygon([(x + 5, y + 8), (x + 10, y + 6), (x + 12, y + 12), (x + 8, y + 17), (x + 4, y + 14)], HAIR_L); d.polygon([(x + 19, y + 9), (x + 25, y + 8), (x + 26, y + 14), (x + 21, y + 16)], HAIR_L)
        zigzag(d, x + 11, y + 33, HAIR_D); zigzag(d, x + 3, y + 46, HAIR_D, 2)
        for k in range(w): d.line((x + k, y + h - 1 - (6 + (k * 5) % 9), x + k, y + h - 1), HAIR_D)
        for e in (0, w - 1): d.line((x + e, y + 6, x + e, y + h - 1), HAIR_D)
        if n == 'tail': d.rectangle((x, y, x + w - 1, y + 2), INK)
    x, y, w, h = tile('cap', HAIR)
    for k in range(8):   # broken ring of light round the crown
        a = x + k * 8; d.polygon([(a + 1, y + 21 + k % 2 * 2), (a + 4, y + 17 + k % 2 * 2), (a + 6, y + 21 + k % 2 * 2), (a + 4, y + 27 + k % 2)], HAIR_L)
    for k in range(4): zigzag(d, x + 3 + k * 16, y + 40, HAIR_D)
    for k in range(0, w, 8): d.line((x + k, y + 2, x + k + 1, y + 14), HAIR_D)
    x, y, w, h = tile('sleeve', COAT)
    d.rectangle((x, y + h - 10, x + w - 1, y + h - 1), INK); d.rectangle((x, y + h - 14, x + w - 1, y + h - 12), HAIR)
    for s in (0, 32): d.rectangle((x + s + 13, y, x + s + 18, y + h - 15), COBALT)
    zigzag(d, x + 2, y + 24, COAT_D); zigzag(d, x + 36, y + 32, COAT_D)
    x, y, w, h = tile('leg', INK); d.rectangle((x + 14, y, x + 16, y + h - 1), HAIR); zigzag(d, x + 3, y + 30, (50, 50, 104)); zigzag(d, x + 20, y + 44, (50, 50, 104))
    x, y, w, h = tile('boot', COAT); d.rectangle((x, y + h - 14, x + w - 1, y + h - 1), INK); d.rectangle((x, y + 14, x + w - 1, y + 19), HAIR); d.rectangle((x, y, x + w - 1, y + 4), INK)
    for k in range(3): d.line((x + 12, y + 25 + k * 7, x + 19, y + 28 + k * 7), INK)
    x, y, w, h = tile('cup', INK); d.rectangle((x + 5, y + 5, x + 26, y + 26), HAIR); d.rectangle((x + 8, y + 8, x + 23, y + 23), INK); star(d, x + 16, y + 16, 7, WHITE)
    x, y, w, h = tile('horn', COAT); d.rectangle((x, y, x + w - 1, y + 9), HAIR); d.rectangle((x, y + h - 14, x + w - 1, y + h - 1), INK); zigzag(d, x + 8, y + 28, COAT_D, 4)
    return im

EYES = ['open', 'half', 'shut', 'happy', 'angry', 'wide', 'dizzy', 'side']      # 2 columns, 4 rows of 64 x 32
def eyes():
    im = Image.new('RGBA', (128, 128), (0, 0, 0, 0))
    for n, name in enumerate(EYES):
        c = Image.new('RGBA', (64, 32), (0, 0, 0, 0)); d = ImageDraw.Draw(c); ink = INK + (255,)
        for s in (0, 1):
            e = Image.new('RGBA', (32, 32), (0, 0, 0, 0)); q = ImageDraw.Draw(e)     # drawn as the eye on the right; the other is mirrored
            q.rectangle((14, 28, 24, 31), BLUSH + (255,)); [q.line((16 + k * 3, 29, 16 + k * 3, 30), MOUTH + (255,)) for k in range(3)]
            if name == 'dizzy':
                for k in range(-6, 7):
                    for t in (0, 1, 2): q.point((15 + k + t, 16 + k), ink); q.point((15 - k + t, 16 + k), ink)
            elif name in ('shut', 'happy'):
                up = name == 'happy'
                for k in range(-9, 10): y = (13 + k * k // 12) if up else (21 - k * k // 16); q.rectangle((15 + k, y, 15 + k, y + 2), ink)
                q.line((24, 16, 27, 13), ink, 2)
            else:
                top = {'half': 15, 'wide': 6, 'angry': 11}.get(name, 9); sx = {'side': -3}.get(name, 0); small = 2 if name == 'wide' else 0
                q.rectangle((7, top + 1, 23, 26), WHITE + (255,)); q.rectangle((7, 26, 8, 26), (0, 0, 0, 0)); q.rectangle((22, 25, 23, 26), (0, 0, 0, 0))
                x0, x1 = 8 + sx + small, 20 + sx - small
                for y in range(top + 1, 27):
                    f = (y - 9) / 18
                    for x in range(x0, x1 + 1):
                        if y == 26 and x in (x0, x1): continue
                        dith = ((x + y) % 2) * 0.1; g = f + dith
                        q.point((x, y), ((56, 26, 122) if g < 0.42 else (126, 82, 232) if g < 0.72 else (208, 172, 255)) + (255,))
                cx, cy = (x0 + x1) // 2, 18
                star(q, cx, cy, 6 - small, WHITE + (255,)); q.rectangle((x0 + 1, max(top + 3, 11), x0 + 2, max(top + 5, 13)), WHITE + (255,))
                for k in range(-10, 12):                                             # heavy upper lash with a flick at the outer corner
                    lift = {'angry': (10 - k) // -4 + 3}.get(name, 0); y = top - 1 + k * k // 26 + (-lift if name == 'angry' else 0)
                    q.rectangle((15 + k, y, 15 + k, y + 3), ink)
                q.rectangle((25, top + 3, 26, top + 9), ink); q.line((27, top + 1, 30, top - 2), ink, 2)
            by = {'angry': 4, 'wide': 0, 'happy': 3}.get(name, 2)
            for k in range(-7, 8): y = by + (k * k // 24) + ((-k + 7) // 4 if name == 'angry' else 0); q.rectangle((15 + k, y, 15 + k, y + 1), HAIR_D + (255,))
            c.paste(e if s else e.transpose(Image.FLIP_LEFT_RIGHT), (32 if s else 0, 0))
        im.paste(c, (n % 2 * 64, n // 2 * 32))
    return im

MOUTHS = ['smile', 'flat', 'cat', 'frown', 'dot', 'smirk', 'wavy', 'teeth', 'small o', 'o', 'big o', 'tall', 'open', 'shout', 'laugh', 'grit']
def mouths():
    im = Image.new('RGBA', (128, 64), (0, 0, 0, 0)); L, D, W = MOUTH_D + (255,), MOUTH + (255,), WHITE + (255,)
    for n, name in enumerate(MOUTHS):
        c = Image.new('RGBA', (32, 16), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
        if name == 'smile': d.line([(11, 5), (13, 7), (19, 7), (21, 5)], L)
        elif name == 'flat': d.line((12, 7, 20, 7), L)
        elif name == 'cat': d.line([(10, 6), (12, 8), (14, 8), (16, 6), (18, 8), (20, 8), (22, 6)], L)
        elif name == 'frown': [d.point((x, 6 + abs(x - 16) // 2), L) for x in range(11, 22)]
        elif name == 'dot': d.rectangle((15, 7, 17, 8), L)
        elif name == 'smirk': d.line([(12, 8), (17, 8), (21, 5)], L)
        elif name == 'wavy': d.line([(9, 7), (11, 5), (13, 8), (15, 5), (17, 8), (19, 5), (21, 8), (23, 6)], L)
        elif name == 'teeth': d.rectangle((10, 4, 22, 9), L); d.rectangle((11, 5, 21, 8), W); d.line((11, 7, 21, 7), D)
        elif name == 'grit': d.rectangle((9, 3, 23, 10), L); d.rectangle((10, 4, 22, 9), W); [d.line((x, 4, x, 9), D) for x in (13, 16, 19)]; d.line((10, 6, 22, 6), D)
        else:
            w, h = {'small o': (4, 5), 'o': (6, 7), 'big o': (9, 10), 'tall': (6, 12), 'open': (12, 7), 'shout': (15, 12), 'laugh': (16, 9)}[name]
            x0, y0 = 16 - w // 2, max(1, 7 - h // 2); flat = name in ('open', 'laugh', 'shout')
            for y in range(h):
                cut = (0 if y < h * 0.45 else int((y - h * 0.45) * 1.1)) if flat else (1 if y in (0, h - 1) else 0) + (1 if w > 6 and y in (0, h - 1) else 0)
                if w - 2 * cut < 1: continue
                d.line((x0 + cut, y0 + y, x0 + w - 1 - cut, y0 + y), L if y < h * 0.55 else D)
            if flat: d.line((x0 + 1, y0, x0 + w - 2, y0), W)
        im.paste(c, (n % 4 * 32, n // 4 * 16))
    return im

def write(folder):
    for n, f in (('color', sheet), ('eyes', eyes), ('mouths', mouths)): f().save(os.path.join(folder, f'rival_{n}.png'))

if __name__ == '__main__': write(os.path.dirname(os.path.abspath(__file__)))
