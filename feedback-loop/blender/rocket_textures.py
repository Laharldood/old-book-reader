"""Paints the rocket's pixel textures. Run by build_rocket.py. Red belongs to the rocket: nothing else in the game uses it."""
from PIL import Image, ImageDraw
import os, math
from rival_textures import star, zigzag

RED, RED_D, RED_L, PINK = (255, 26, 46), (176, 10, 44), (255, 104, 112), (255, 206, 206)
SHELL, SHELL_D, INK, WHITE, DEEP = (238, 240, 255), (184, 188, 226), (18, 18, 46), (255, 255, 255), (92, 4, 30)
ORANGE, YELLOW = (255, 138, 40), (255, 224, 110)
TILES = {'nose': (0, 0, 128, 64), 'shell': (128, 0, 128, 64), 'fin': (0, 64, 64, 64), 'red': (64, 64, 16, 16), 'reddark': (80, 64, 16, 16), 'ink': (96, 64, 16, 16), 'white': (112, 64, 16, 16),
         'glow': (64, 80, 16, 16), 'pale': (80, 80, 16, 16), 'nozzle': (64, 96, 64, 32)}

def sheet():
    im = Image.new('RGB', (256, 128), RED); d = ImageDraw.Draw(im)
    def tile(n, c): x, y, w, h = TILES[n]; d.rectangle((x, y, x + w - 1, y + h - 1), c); return x, y, w, h
    for n, c in (('red', RED), ('reddark', RED_D), ('ink', INK), ('white', WHITE), ('glow', YELLOW), ('pale', SHELL)): tile(n, c)
    # warhead, unrolled: the belly is in the middle, the back is at both ends, the nose is at the top
    x, y, w, h = tile('nose', RED)
    for k in range(w): d.line((x + k, y + h - 1 - (5 + (k * 5) % 7), x + k, y + h - 1), RED_D)
    for c in (0, w):                                                    # shine along the back, painted as separate chips
        for ox, oy, a, b in ((-3, 10, 6, 9), (-5, 23, 9, 13), (5, 27, 4, 7)):
            for yy in range(b):
                for xx in range(a):
                    px = (c + ox + xx + yy // 4) % w
                    if (xx in (0, a - 1)) and yy in (0, b - 1): continue
                    im.putpixel((x + px, y + oy + yy), PINK)
    for k in (38, 82): zigzag(d, x + k - 34 if k == 38 else x + k + 34, y + 45, RED_D, 3)
    # body, unrolled the same way
    x, y, w, h = tile('shell', SHELL)
    d.rectangle((x, y, x + w - 1, y + 5), INK); d.rectangle((x, y + h - 7, x + w - 1, y + h - 1), INK)
    for yy in range(12):                                                # hazard band
        for xx in range(w): im.putpixel((x + xx, y + 8 + yy), RED if (xx + yy) % 16 < 8 else INK)
    for k in range(4): star(d, x + 16 + k * 32, y + 36, 8, INK); zigzag(d, x + (k * 32 + 28) % 118, y + 44, SHELL_D, 3); d.rectangle((x + k * 32, y + 27, x + k * 32 + 4, y + 28), SHELL_D); d.rectangle((x + k * 32, y + 31, x + k * 32 + 2, y + 32), SHELL_D)
    # fin: left edge leads, bottom is the outer tip
    x, y, w, h = tile('fin', RED)
    for k in range(w): d.line((x + k, y + h - 13 - (k * 3) % 5, x + k, y + h - 1), INK)
    d.rectangle((x, y, x + 6, y + h - 14), RED_L); d.rectangle((x + w - 7, y, x + w - 1, y + h - 14), RED_L); zigzag(d, x + 12, y + 22, RED_D, 4, 3); zigzag(d, x + 38, y + 30, RED_D, 4, 3); d.rectangle((x, y, x + w - 1, y + 3), RED_D)
    x, y, w, h = tile('nozzle', INK); d.rectangle((x, y + 10, x + w - 1, y + 13), SHELL_D); d.rectangle((x, y + h - 5, x + w - 1, y + h - 1), ORANGE)
    return im

EYES = ['angry', 'furious', 'wide', 'shut', 'happy', 'dizzy', 'sly', 'star']        # 4 across, 2 down, 32 x 32. The nose is to the right, one drawing serves both sides
def eyes():
    im = Image.new('RGBA', (128, 64), (0, 0, 0, 0)); I, W = INK + (255,), WHITE + (255,)
    for n, name in enumerate(EYES):
        c = Image.new('RGBA', (32, 32), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
        if name in ('shut', 'happy'):
            for x in range(4, 28): k = (x - 16) ** 2 // 18; y = 12 + k if name == 'happy' else 22 - k; d.rectangle((x, y, x, y + 3), I)
        elif name == 'dizzy':
            d.ellipse((3, 5, 28, 28), W, I, 2)
            pts = [(16 + (2 + a * 0.62) * math.cos(a * 0.9), 17 + (2 + a * 0.55) * math.sin(a * 0.9)) for a in range(15)]; d.line(pts, I, 2)
        else:
            slope, lift = {'angry': (0.42, 7), 'furious': (0.62, 6), 'wide': (0, 3), 'sly': (0.05, 14), 'star': (0.1, 5)}[name]
            for x in range(3, 29):
                top = round(lift + slope * (x - 3) + (abs(x - 16) ** 2 / 40 if name in ('wide', 'star') else 0)); bot = 28 - (x - 16) ** 2 // 22
                if bot - top < 7: d.rectangle((x, top, x, max(top + 2, bot)), I); continue
                d.rectangle((x, top, x, bot), I); d.rectangle((x, top + (2 if name == 'wide' else 4), x, bot - 2), W if 4 < x < 27 else I)
            if name == 'star': star(d, 17, 17, 8, I)
            else:
                pw, ph = {'angry': (7, 9), 'furious': (3, 5), 'wide': (4, 5), 'sly': (8, 9)}[name]; px, py = {'wide': (15, 14), 'furious': (17, 19), 'sly': (17, 17)}.get(name, (16, 16))
                for yy in range(py, min(27, py + ph)):
                    for xx in range(px, px + pw):
                        if c.getpixel((xx, yy)) == W: c.putpixel((xx, yy), I)
                if pw > 5: d.rectangle((px + 1, py + 2, px + 2, py + 3), W)
        im.paste(c, (n % 4 * 32, n // 4 * 32))
    return im

MOUTHS = ['grin', 'bite', 'open', 'roar', 'flat', 'wavy', 'small', 'tongue']        # 2 across, 4 down, 64 x 32. Wrapped round the belly, the nose is up
def mouths():
    im = Image.new('RGBA', (128, 128), (0, 0, 0, 0)); I, W, D, T = (c + (255,) for c in (INK, WHITE, DEEP, RED_L))
    for n, name in enumerate(MOUTHS):
        c = Image.new('RGBA', (64, 32), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
        if name == 'small': d.ellipse((25, 7, 38, 20), I); d.ellipse((28, 10, 35, 17), D)
        elif name in ('flat', 'wavy'):
            for x in range(14, 50): y = 11 + (x - 32) ** 2 // 40 + (round(2.4 * math.sin(x * 0.8)) if name == 'wavy' else 0); d.rectangle((x, y, x, y + 2), I)
        else:
            H, bite = {'grin': 5, 'bite': 6.5, 'open': 8, 'roar': 11.5, 'tongue': 9}[name], name in ('bite', 'grin')
            for x in range(2, 62):
                k = (x - 31.5) / 30; mid = H + 1.5 + (28 - H - 3) * k * k * 0.95; h = H * (1 - k * k) ** 0.6 + 1; a, b = round(mid - h), round(mid + h); tri = abs((x + 1) % 8 - 4) / 4
                for y in range(max(0, a), min(32, b + 1)):
                    if y in (a, b) or x in (2, 61): q = I
                    elif bite: q = I if abs(y - (mid + (tri - 0.5) * H * 0.7)) < 0.8 else W
                    else: L = 1 + (1 - tri) * h * (0.85 if name != 'roar' else 0.7); q = W if (y - a < L or b - y < L * 0.8) else (T if name in ('tongue', 'roar') and y > mid + h * 0.1 and abs(k) < 0.42 else D)
                    c.putpixel((x, y), q)
        im.paste(c, (n % 2 * 64, n // 2 * 32))
    return im

def flames():
    """4 frames side by side, 32 x 64 each. The nozzle end is at the top."""
    im = Image.new('RGBA', (128, 64), (0, 0, 0, 0))
    for f in range(4):
        for x in range(32):
            jag = lambda s: abs(((x + f * s) % 8) - 4) * 2 + ((x * 7 + f * 5) % 4)
            for y in range(64):
                L = 62 - jag(3) * 1.6 - ((x // 8 + f) % 3) * 5
                if y > L: continue
                q = WHITE if y < L * 0.22 + jag(5) * 0.5 else YELLOW if y < L * 0.5 + jag(2) * 0.6 else ORANGE if y < L * 0.8 + jag(1) * 0.4 else RED
                im.putpixel((f * 32 + x, y), q + (255,))
    return im

def write(folder):
    for n, f in (('color', sheet), ('eyes', eyes), ('mouths', mouths), ('flame', flames)): f().save(os.path.join(folder, f'rocket_{n}.png'))
