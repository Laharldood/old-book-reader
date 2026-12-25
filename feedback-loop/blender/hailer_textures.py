"""Paints the player's loudhailer, glove and sleeve. Run by build_hailer.py. Cyan is always the player."""
from PIL import Image, ImageDraw
import os
from rival_textures import star, zigzag

CYAN, CYAN_D, CYAN_L, INK, NAVY, NAVY_L = (95, 240, 255), (30, 158, 214), (212, 252, 255), (18, 18, 46), (30, 34, 92), (58, 66, 156)
PALE, PALE_D, WHITE, RED = (238, 240, 255), (184, 188, 226), (255, 255, 255), (255, 26, 46)
TILES = {'bell': (0, 0, 128, 64), 'body': (128, 0, 64, 64), 'inner': (192, 0, 64, 64), 'glove': (0, 64, 32, 32), 'finger': (32, 64, 32, 32), 'sleeve': (64, 64, 64, 64), 'grip': (0, 96, 32, 32),
         'ink': (128, 64, 16, 16), 'cyan': (144, 64, 16, 16), 'pale': (160, 64, 16, 16), 'navy': (176, 64, 16, 16)}

def sheet():
    im = Image.new('RGB', (256, 128), INK); d = ImageDraw.Draw(im)
    def tile(n, c): x, y, w, h = TILES[n]; d.rectangle((x, y, x + w - 1, y + h - 1), c); return x, y, w, h
    for n, c in (('ink', INK), ('cyan', CYAN), ('pale', PALE), ('navy', NAVY)): tile(n, c)
    # bell, unrolled: the wide mouth is at the top, the neck at the bottom
    x, y, w, h = tile('bell', PALE); d.rectangle((x, y, x + w - 1, y + 5), CYAN); d.rectangle((x, y + 6, x + w - 1, y + 14), INK); [d.line((x + k, y + 15, x + k, y + 15 + (k * 5) % 6), INK) for k in range(w)]; d.rectangle((x, y + h - 12, x + w - 1, y + h - 1), INK); d.rectangle((x, y + h - 9, x + w - 1, y + h - 6), CYAN)
    for k in range(4): zigzag(d, x + 6 + k * 32, y + 40, PALE_D, 4); d.rectangle((x + k * 32 + 20, y + 26, x + k * 32 + 27, y + 27), PALE_D); d.rectangle((x + k * 32 + 20, y + 30, x + k * 32 + 24, y + 31), PALE_D)
    for c in (16, 80): star(d, x + c, y + 34, 13, INK); star(d, x + c, y + 34, 5, CYAN)
    x, y, w, h = tile('body', INK)
    for k in range(0, w, 16): d.rectangle((x + k + 2, y + 8, x + k + 5, y + 40), NAVY); d.rectangle((x + k + 9, y + 12, x + k + 10, y + 13), PALE_D)
    d.rectangle((x, y + h - 16, x + w - 1, y + h - 13), CYAN); d.rectangle((x, y + 3, x + w - 1, y + 4), NAVY_L)
    x, y, w, h = tile('inner', CYAN_D); d.rectangle((x, y, x + w - 1, y + 12), CYAN)
    for k in range(w): d.line((x + k, y + 12, x + k, y + 13 + (k * 5) % 7), CYAN)
    d.rectangle((x, y + 34, x + w - 1, y + 36), NAVY); d.rectangle((x, y + 48, x + w - 1, y + 63), NAVY)
    x, y, w, h = tile('glove', NAVY); d.rectangle((x, y + 2, x + w - 1, y + 4), CYAN); star(d, x + 16, y + 17, 7, CYAN); star(d, x, y + 17, 4, NAVY_L); d.rectangle((x, y + h - 5, x + w - 1, y + h - 1), INK)
    x, y, w, h = tile('finger', NAVY); d.rectangle((x, y + 9, x + w - 1, y + 10), NAVY_L); d.rectangle((x, y + 20, x + w - 1, y + 21), NAVY_L); d.rectangle((x, y + 26, x + w - 1, y + h - 1), CYAN_L)
    x, y, w, h = tile('sleeve', INK); d.rectangle((x, y, x + w - 1, y + 7), CYAN); d.rectangle((x, y + 8, x + w - 1, y + 10), PALE)
    for s in (12, 44): d.rectangle((x + s, y + 11, x + s + 6, y + h - 1), NAVY_L); d.rectangle((x + s + 2, y + 11, x + s + 4, y + h - 1), CYAN)
    zigzag(d, x + 24, y + 24, NAVY_L, 4); zigzag(d, x + 54, y + 38, NAVY_L, 2); star(d, x + 30, y + 42, 8, PALE)
    x, y, w, h = tile('grip', INK); [d.line((x, y + k, x + w - 1, y + k), NAVY_L) for k in range(3, h, 5)]
    return im

SCREENS = ['idle', 'idle 2', 'alert', 'charge 1', 'charge 2', 'charge 3', 'win', 'out']    # 4 across, 2 down, 16 x 16: the little screen on the back
def screens():
    im = Image.new('RGBA', (64, 32), INK + (255,))
    art = {'alert': ['......##......', '......##......', '......##......', '......##......', '......##......', '......##......', '..............', '......##......', '......##......'],
           'win': ['..............', '..##......##..', '.#..#....#..#.', '..............', '..............', '..#........#..', '...########...', '....######....', '..............'],
           'out': ['.#..#....#..#.', '..##......##..', '..##......##..', '.#..#....#..#.', '..............', '..............', '....######....', '...#......#...', '..............']}
    for n, name in enumerate(SCREENS):
        c = Image.new('RGBA', (16, 16), INK + (255,)); d = ImageDraw.Draw(c); col = (RED if name == 'alert' else CYAN) + (255,)
        if name in art: [c.putpixel((1 + x, 3 + y), col) for y, row in enumerate(art[name]) for x, ch in enumerate(row) if ch == '#']
        elif name.startswith('idle'):
            for k, hgt in enumerate((2, 5, 8, 4, 6) if name == 'idle' else (4, 2, 5, 8, 3)): d.rectangle((2 + k * 3 - 1, 8 - hgt // 2, 2 + k * 3, 8 - hgt // 2 + hgt - 1), col)
        else:
            for k in range(3): d.rectangle((2, 11 - k * 4, 13, 13 - k * 4), col if k < int(name[-1]) else NAVY + (255,))
        im.paste(c, (n % 4 * 16, n // 4 * 16))
    return im

def write(folder):
    for n, f in (('color', sheet), ('screens', screens)): f().save(os.path.join(folder, f'hailer_{n}.png'))
