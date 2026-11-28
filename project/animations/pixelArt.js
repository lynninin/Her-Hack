function painter(canvas) {
  const context = canvas.getContext('2d')
  return (color, x, y, width, height) => {
    context.fillStyle = color
    context.fillRect(x, y, width, height)
  }
}

export function drawScenery(canvas) {
  const paint = painter(canvas)
  paint('#f3ecd2', 0, 0, 200, 112)
  paint('#c1dde0', 0, 0, 200, 24)
  paint('#d9e6dd', 0, 24, 200, 10)
  paint('#e7ebd4', 0, 34, 200, 17)
  paint('#edecd0', 0, 51, 200, 33)
  paint('#c7d7a1', 0, 84, 200, 28)
  paint('#b5c991', 0, 94, 200, 18)
  paint('#a9bf82', 0, 107, 200, 5)

  function cloud(x, y) {
    paint('#e2eade', x + 2, y + 4, 25, 6)
    paint('#f7f1dc', x, y + 3, 23, 5)
    paint('#f7f1dc', x + 3, y + 1, 8, 5)
    paint('#f7f1dc', x + 7, y, 10, 6)
    paint('#f7f1dc', x + 16, y + 2, 4, 4)
  }
  cloud(24, 10)
  cloud(150, 15)
  cloud(87, 6)
  paint('#ead18e', 171, 5, 9, 10)
  paint('#f0da9d', 169, 7, 13, 6)

  function tree(x, ground, size, colors) {
    const [dark, middle, light] = colors
    const tile = Math.max(2, Math.floor(size / 9))
    const top = ground - size
    paint('#80684b', x - 1, top + tile * 5, 3, size - tile * 5)
    paint(dark, x - tile, top, tile * 2 + 1, tile * 6)
    paint(dark, x - tile * 2, top + tile, tile * 4 + 1, tile * 6)
    paint(dark, x - tile * 3, top + tile * 3, tile * 6 + 1, tile * 5)
    paint(dark, x - tile * 4, top + tile * 5, tile * 8 + 1, tile * 3)
    paint(middle, x - tile, top + tile, tile * 3, tile * 5)
    paint(middle, x - tile * 2, top + tile * 3, tile * 4, tile * 4)
    paint(middle, x - tile * 3, top + tile * 5, tile * 6, tile * 2)
    paint(light, x - tile, top + tile, tile, tile * 3)
    paint(light, x - tile * 2, top + tile * 4, tile * 2, tile)
    paint(light, x - tile * 2, top + tile * 6, tile, tile)
  }

  const distant = ['#a5bf94', '#b1c99b', '#c4d4aa']
  const side = ['#71966d', '#91ad74', '#a6bd82']
  const near = ['#426b4b', '#67915a', '#86a86c']
  for (const [x, height] of [[3, 33], [15, 30], [26, 18], [35, 21], [46, 16], [158, 17], [169, 19], [180, 27], [191, 23], [199, 34]]) {
    tree(x, 90, height, distant)
  }
  tree(2, 101, 38, near)
  tree(16, 99, 29, side)
  tree(188, 98, 27, side)
  tree(199, 101, 44, near)
  paint('#e4dcaf', 69, 101, 62, 2)
  paint('#e4dcaf', 67, 103, 66, 3)
  paint('#dad09f', 65, 106, 70, 2)

  for (const [x, y] of [[8, 103], [24, 96], [39, 107], [49, 98], [151, 102], [161, 107], [179, 100], [187, 107]]) {
    paint('#759863', x - 1, y + 1, 4, 2)
    paint('#527954', x, y, 1, 2)
    paint('#ebc66d', x + 1, y - 1, 2, 2)
  }
}

export function drawGuide(canvas) {
  const paint = painter(canvas)
  paint('#294832', 0, 0, 42, 42)
  paint('#456946', 2, 2, 38, 38)
  paint('#61804b', 3, 3, 36, 36)
  paint('#83ad62', 6, 6, 30, 30)
  paint('#a8be76', 9, 9, 24, 24)
  paint('#ebc66d', 5, 8, 2, 2)
  paint('#ebc66d', 36, 14, 2, 2)
  paint('#ebc66d', 7, 27, 2, 2)

  const palette = {
    d: '#2c3527', g: '#375a37', l: '#588449', h: '#86a957', y: '#e8bc61',
    w: '#896343', s: '#a96e4e', b: '#d79562', f: '#f3ba83', p: '#f9d5a5',
    c: '#e6d49d', r: '#9c653b', e: '#253729',
  }
  const sprite = [
    '.........dd.........',
    '.......ddggdd.......',
    '......dgglllgd......',
    '.....dgghhlllgd.....',
    '....dgghhhlllgd.....',
    '....dglhhlllggdd....',
    '...dggllllgggggd....',
    '..dgggggggggygggd...',
    '..ddddddgggyyyggdd..',
    '.....dwwddggydgggd..',
    '....dwwwwddddddddd..',
    '....dwpsffssffwd....',
    '...dwbpffpffppwd....',
    '...dbpppepppeffd....',
    '...dbpppepppefbd....',
    '...dsfppppppffsd....',
    '....dsfpprpffsd.....',
    '.....dsffffbsd......',
    '......ddbbdd........',
    '.....dggyccggd......',
    '....dglyyyyylgd.....',
    '...dgglyyyyllggd....',
    '...dwwgrrgrgwwgd....',
    '...dwwgllgllwwgd....',
    '...ddddddddddddd....',
  ]
  for (const [row, line] of sprite.entries()) {
    for (const [column, symbol] of [...line].entries()) {
      if (palette[symbol]) paint(palette[symbol], column + 11, row + 8, 1, 1)
    }
  }
}
