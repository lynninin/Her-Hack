function painter(canvas) {
  const context = canvas.getContext('2d')
  return (color, x, y, width, height) => {
    context.fillStyle = color
    context.fillRect(x, y, width, height)
  }
}

export function drawScenery(canvas) {
  // Same amber / evergreen palette and stepped silhouettes as the walking world.
  // The center stays a quiet, light clearing for coordinates, diagrams and formulas.
  canvas.width = 320
  canvas.height = 180
  const paint = painter(canvas)
  let seed = 281
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296
  const rect = (color,x,y,w,h) => paint(color,Math.round(x),Math.round(y),Math.round(w),Math.round(h))
  rect('#eae1c5',0,0,320,180)
  rect('#d0dcba',0,0,320,28)
  rect('#dce2c1',0,28,320,25)
  rect('#e7e4c5',0,53,320,21)
  rect('#eee7cd',0,74,320,62)
  rect('#e7dfbc',0,136,320,22)
  rect('#d7d4aa',0,158,320,22)

  // Low-contrast golden light and a pair of small stepped clouds, away from the center.
  rect('#e4ce96',276,8,15,16)
  rect('#f2dda2',279,5,10,22)
  rect('#f2dda2',273,10,22,11)
  const cloud=(x,y)=>{
    rect('#d7d7b8',x+2,y+5,24,5)
    rect('#f0e8ce',x,y+3,24,5)
    rect('#f0e8ce',x+4,y+1,9,5)
    rect('#f0e8ce',x+9,y,9,6)
  }
  cloud(24,13);cloud(220,20)

  // Home landscape's tiered evergreen silhouette, softened for projection.
  const distant=['#aab994','#bbc9a2','#cccfaa','#d7d9b5']
  const middle=['#7e9867','#96ab73','#adbb83','#c0c795']
  const near=['#547650','#75945b','#91a86b','#b0bd80']
  function tree(x,y,scale,colors){
    const d=(a,b,w,h,c)=>rect(c,x+a*scale,y+b*scale,w*scale,h*scale)
    d(-9,0,22,2,'#87986c');d(-2,-20,5,21,'#947d56');d(1,-17,2,17,'#b59b69')
    for(let i=0;i<4;i++){
      const w=10+i*7,t=-47+i*8
      d(-w/2,t,w,13,colors[0]);d(-w/2+2,t+1,w-4,10,colors[1])
      d(-w/2+3,t+2,w/2,6,colors[2]);d(-w/2+4,t+2,w/3,2,colors[3])
    }
  }
  for(const [x,y,s] of [[5,144,.8],[18,145,.8],[32,148,.65],[47,149,.52],[273,149,.58],[288,147,.72],[301,144,.8],[316,143,.88]])tree(x,y,s,distant)
  for(const [x,y,s] of [[5,162,.99],[20,160,.83],[36,165,.66],[284,165,.65],[299,161,.83],[316,163,1.0]])tree(x,y,s,middle)
  tree(0,172,1.2,near);tree(320,173,1.23,near)
  // Subtle pixel grass, path gravel, and warm flowers clustered at the edges only.
  for(let i=0;i<280;i++){
    const x=random()*320,y=155+random()*25
    if(x>56&&x<264&&y<170)continue
    rect(['#c4c99c','#b8c38d','#d9d8ab','#b1ba83'][i%4],x,y,1+random()*2,1)
  }
  rect('#dac49a',74,169,172,2);rect('#e6d3a8',67,171,185,4);rect('#d8c096',62,175,195,5)
  for(let i=0;i<78;i++){const x=70+random()*180,y=172+random()*8;rect(i%2?'#cdb68a':'#f0dfb2',x,y,1+random(),1)}
  for(const [x,y] of [[10,169],[25,171],[44,165],[55,173],[264,170],[280,166],[296,174],[309,169]]){
    rect('#78945b',x,y,1,4);rect('#e7c17d',x-1,y-1,3,2);rect('#f3d89c',x,y-2,1,2)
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
