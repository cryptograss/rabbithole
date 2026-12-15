#!/usr/bin/env python3
"""Draw chef.png from the chef's own characters (src/deliveries/chef.txt).

The bar's button is 24px, and 42 lines of text do not survive being drawn that
small as text: at one device pixel to a CSS pixel Chromium drew nothing at all.
So the art is drawn once, large, in Liberation Mono Bold, and made small here:
144px square, white, its ink in the alpha, for a stylesheet to colour through a
mask (RabbitholeHeader.vue). Run from the repository's top after chef.txt changes:

    python3 src/images/draw-chef.py
"""
from PIL import Image, ImageDraw, ImageFont

FONT = '/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf'
CELL = (12, 20)  # a character's cell at 20px: six wide for every ten tall
SIZE = 144

rows = open('src/deliveries/chef.txt').read().rstrip().split('\n')
font = ImageFont.truetype(FONT, 20)
width, height = max(len(r) for r in rows) * CELL[0], len(rows) * CELL[1]
art = Image.new('L', (width, height), 0)
pen = ImageDraw.Draw(art)
for i, row in enumerate(rows):
    for j, char in enumerate(row):
        if char != ' ':
            pen.text((j * CELL[0], i * CELL[1]), char, fill=255, font=font, stroke_width=1, stroke_fill=255)

side = max(width, height)
square = Image.new('L', (side, side), 0)
square.paste(art, ((side - width) // 2, (side - height) // 2))
ink = square.resize((SIZE, SIZE), Image.LANCZOS)
# Thin strokes average out pale when 42 lines become 144px: the ink a little heavier.
ink = ink.point(lambda a: min(255, int((a / 255.0) ** 0.6 * 255 * 1.25)))
out = Image.new('RGBA', (SIZE, SIZE), (255, 255, 255, 0))
out.putalpha(ink)
out.save('src/images/chef.png', optimize=True)
