// Original pixel-art landscape. All landmarks share one continuous trail.
export const locations = {battle:445,animation:855,forest:1265};
export const WORLD_WIDTH=1510, WORLD_HEIGHT=264, START_X=120;
export const WALK_SPEED=200, MAX_VIEW_WIDTH=370;
export const TRAIL_POSITION_KEY='knowledge-forest:trail-position-v2';
export const OLD_TRAIL_POSITION_KEY='knowledge-forest:trail-position';
export function migrateTrailPosition(x){
  if(!Number.isFinite(x))return START_X;
  const old=[0,120,550,1050,1550,1850],current=[0,START_X,locations.battle,locations.animation,locations.forest,WORLD_WIDTH];
  x=Math.max(0,Math.min(old.at(-1),x));
  const i=Math.max(1,old.findIndex(p=>p>=x));
  return current[i-1]+(x-old[i-1])/(old[i]-old[i-1])*(current[i]-current[i-1]);
}
// Positions are attached to the world. Camera movement only changes their screen projection.
export function fireflyPosition(index,time){
  return {x:24+index*37+Math.sin(time/950+index)*5,y:78+(index*37)%92+Math.sin(time/760+index)*4};
}
export function advancePosition(pos, target, seconds, speed=WALK_SPEED) {
  const delta=target-pos;
  return pos+Math.sign(delta)*Math.min(Math.abs(delta),Math.max(0,seconds)*speed);
}
export function cameraViewport(width,height) {
  const scale=Math.max(width/MAX_VIEW_WIDTH,height/WORLD_HEIGHT);
  const scaledWidth=Math.ceil(WORLD_WIDTH*scale),scaledHeight=Math.ceil(WORLD_HEIGHT*scale);
  const scaleX=scaledWidth/WORLD_WIDTH,scaleY=scaledHeight/WORLD_HEIGHT;
  const viewW=width/scaleX,viewH=height/scaleY;
  // Fixed vertical framing: the avatar follows the winding ground, not the entire viewport.
  const y=Math.max(0,Math.min(WORLD_HEIGHT-viewH,201-viewH*.76));
  return {scaledWidth,scaledHeight,scaleX,scaleY,viewW,viewH,y};
}
export function cameraTargetX(pos,viewW){
  return Math.max(0,Math.min(WORLD_WIDTH-viewW,pos-viewW*.45));
}
export function trailY(x) { return Math.round(201 + 12*Math.sin((x+18)/49) + 6*Math.sin(x/23)); }
export function buildForestLandscape() {
  const W=WORLD_WIDTH,H=WORLD_HEIGHT;
  const scene=document.createElement('canvas'); scene.width=W;scene.height=H;
  const g=scene.getContext('2d');g.imageSmoothingEnabled=false;
  let seed=421;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const r=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
  const poly=(points,c)=>{g.fillStyle=c;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();};
  const tree=(x,y,s=1,variant=0)=>{
    const rect=(a,b,w,h,c)=>r(x+a*s,y+b*s,w*s,h*s,c);
    rect(-10,0,25,3,'#2b473b55');rect(-2,-22,5,23,'#604a34');rect(1,-18,2,18,'#9c7750');
    const colors=variant?['#294d39','#386547','#548350','#79a15b']:['#254b3e','#396747','#568451','#86a65d'];
    for(let i=0;i<4;i++){const w=10+i*7,top=-47+i*8;rect(-w/2,top,w,13,colors[0]);rect(-w/2+2,top,w-4,10,colors[1]);rect(-w/2+3,top+1,w/2,6,colors[2]);rect(-w/2+4,top+1,Math.max(3,w/3),2,colors[3]);}
  };
  const shrub=(x,y,s=1)=>{r(x-5*s,y-4*s,12*s,4*s,'#36563e');r(x-3*s,y-7*s,8*s,6*s,'#63814c');r(x-2*s,y-7*s,5*s,2*s,'#8d9d61');};
  const flower=(x,y)=>{r(x,y,1,4,'#4c6943');r(x-1,y-1,3,2,rand()>.5?'#e9cc7c':'#e5b7a0');};
  // Dawn sky, distant ridges, and a layered evergreen canopy.
  r(0,0,W,H,'#b5c8a7');r(0,0,W,43,'#c0d1b6');r(0,43,W,32,'#a2bc98');
  r(63,13,23,23,'#f2db9c');r(66,10,17,29,'#f2db9c');
  for(let i=0;i<Math.ceil(W/48)+1;i++){const x=i*48-24,y=55+rand()*20;poly([[x,y+12],[x+27,y-16],[x+51,y+12]],'#849f83');}
  for(let i=0;i<Math.ceil(W/9)+1;i++){const x=i*9+rand()*4;tree(x,104+rand()*13,.65+rand()*.48,i%2);}
  r(0,101,W,H-101,'#81975c');r(0,132,W,H-132,'#90a36a');
  for(let i=0;i<11000;i++){const x=rand()*W,y=105+rand()*(H-105);r(x,y,1+Math.floor(rand()*3),1,['#71894f','#9eae70','#a9b579','#607c4d'][Math.floor(rand()*4)]);}
  // The continuous winding path, with edge shading and tiny stones.
  for(let x=0;x<W;x++){let y=trailY(x);r(x,y-13,1,28,'#667b4c');r(x,y-10,1,22,'#b6a571');r(x,y-8,1,17,'#d6bd87');r(x,y-7,1,2,'#e7d1a0');}
  for(let i=0;i<1100;i++){const x=rand()*W,y=trailY(x)-6+rand()*13;r(x,y,1+rand()*2,1,['#b5a070','#e7d39f','#c9ad7d'][i%3]);}
  const branch=(x,top)=>{for(let y=top;y<trailY(x);y++){const dx=Math.round(3*Math.sin(y/10));r(x-8+dx,y,16,1,'#b0a374');r(x-6+dx,y,12,1,'#d5be8a');}};
  Object.values(locations).forEach(x=>branch(x,158));
  // Woodland between the three clearings.
  for(let x=12;x<W;x+=15+Math.round(rand()*24)){if(Object.values(locations).every(c=>Math.abs(x-c)>72))tree(x,150+rand()*34,.9+rand()*.38,x%2);}
  for(let i=0;i<380;i++){const x=rand()*W,y=126+rand()*54;if(Object.values(locations).every(c=>Math.abs(c-x)>57))shrub(x,y,.6+rand());}
  // Battle arena: stone ring, banners, timber palisade and crossed swords.
  const arena=locations.battle;
  r(arena-53,105,106,68,'#586c44');r(arena-48,101,96,66,'#ac9767');r(arena-43,106,86,54,'#c8af79');
  for(let x=arena-45;x<arena+45;x+=8){r(x,101,7,9,'#8d8270');r(x,101,7,3,'#c8c3a0');r(x,159,7,7,'#877b63');r(x,159,7,2,'#d3c3a0');}
  for(let y=110;y<158;y+=8){r(arena-50,y,7,7,'#8e8269');r(arena+43,y,7,7,'#8e8269');}
  for(const x of [arena-48,arena+48]){r(x-1,77,3,32,'#5e4935');r(x-2,77,5,3,'#e4c689');r(x-1,82,15,15,'#9a5945');r(x,84,12,3,'#c3825c');r(x+3,89,5,6,'#dbbd78');}
  r(arena-11,156,22,10,'#d5be8a');r(arena-13,156,3,9,'#66583f');r(arena+10,156,3,9,'#66583f');
  // Training targets, swords and shields.
  for(const x of [arena-27,arena+27]){r(x-1,125,3,21,'#6c5039');r(x-7,120,15,13,'#896044');r(x-5,121,11,10,'#e3cb91');r(x-2,124,5,4,'#a95e4a');}
  for(let i=0;i<23;i++){r(arena-11+i,117+i,3,3,'#efeed4');r(arena+11-i,117+i,3,3,'#d9dccc');}
  r(arena-13,137,12,3,'#644e38');r(arena+2,137,12,3,'#644e38');
  // Timber cinema cabin with a lit screen, projector sign and porch.
  const c=locations.animation;
  r(c-57,166,114,5,'#536c46');r(c-44,104,88,58,'#674738');r(c-40,107,80,54,'#b48b5b');
  for(let y=110;y<160;y+=7){r(c-40,y,80,1,'#896341');r(c-40,y+1,80,1,'#c99f68');}
  poly([[c-55,105],[c-37,84],[c-13,72],[c+16,72],[c+40,85],[c+55,105]],'#3f5140');
  poly([[c-54,102],[c-36,82],[c-12,70],[c+15,70],[c+38,82],[c+54,102]],'#62764b');
  for(let i=0;i<6;i++){const y=77+i*4,w=20+i*13;r(c-w/2,y,w,2,'#85905c');}
  r(c+27,70,8,17,'#6f6550');r(c+25,68,12,4,'#b3a786');
  r(c-48,103,96,4,'#34493b');r(c-40,108,80,3,'#d8ba81');
  r(c-31,118,22,23,'#4e4e3d');r(c-28,121,16,17,'#ecd7a0');r(c-26,123,12,13,'#b5c29a');
  r(c+10,118,22,23,'#4e4e3d');r(c+13,121,16,17,'#e7c77f');r(c+20,121,2,17,'#88623e');r(c+13,128,16,2,'#88623e');
  r(c-9,129,18,32,'#4e4535');r(c-6,132,12,28,'#786044');r(c+2,147,2,2,'#f2d07e');
  r(c-15,160,30,5,'#bf9d68');r(c-18,165,36,4,'#957952');
  r(c-14,106,28,15,'#453d32');r(c-12,108,24,11,'#e9d4a2');poly([[c-3,110],[c-3,117],[c+5,114]],'#576c4d');
  for(const x of [c-47,c+44]){r(x,126,3,25,'#634b37');r(x-2,126,7,8,'#654830');r(x-1,128,5,4,'#f4d47d');}
  // Personal estate: fenced garden, little cottage, fruit trees and planted beds.
  const f=locations.forest;
  r(f-51,106,105,70,'#b0b77b');r(f-48,109,99,64,'#899e61');
  for(let x=f-51;x<=f+53;x+=9){r(x,106,2,8,'#c8b782');r(x,167,2,10,'#d2bd85');}
  r(f-52,110,107,2,'#bba875');r(f-52,171,43,2,'#c5ac72');r(f+9,171,46,2,'#c5ac72');
  for(let y=112;y<168;y+=8){r(f-51,y,4,3,'#c8b782');r(f+50,y,4,3,'#c8b782');}
  r(f+46,114,2,54,'#ad9867');r(f-48,114,2,54,'#ad9867');
  r(f-21,103,42,39,'#a77c51');r(f-17,107,34,34,'#dfc18b');
  poly([[f-29,105],[f,80],[f+29,105]],'#594c3b');poly([[f-28,101],[f,77],[f+28,101]],'#97704b');r(f-24,101,48,4,'#5e4c39');
  r(f-5,121,11,21,'#67523c');r(f-15,112,9,9,'#f4e0a1');r(f+8,112,9,9,'#f4e0a1');
  r(f-4,142,8,27,'#d6bc84');r(f-8,168,16,7,'#d6bc84');
  for(const x of [f-34,f+34]){r(x-10,144,20,18,'#64533b');r(x-8,146,16,14,'#96754b');for(let j=0;j<3;j++){r(x-6+j*5,149,3,9,'#587e45');r(x-7+j*5,149,5,4,'#a0b95b');r(x-5+j*5,147,2,2,'#e3bf6b');}}
  for(const x of [f-36,f+36]){tree(x,140,.6,1);r(x-5,115,3,3,'#d98a66');r(x+4,121,3,3,'#d98a66');}
  // Foreground ferns, stones, wildflowers, and forest border.
  for(let i=0;i<690;i++){const x=rand()*W,y=trailY(x)+17+rand()*40;if(y>H)continue;if(i%5===0)shrub(x,y,.6+rand());else if(i%3===0)flower(x,y);else r(x,y,2,1,'#759252');}
  for(let x=-8;x<W;x+=35+Math.round(rand()*45))tree(x,270+rand()*11,1.03+rand()*.45,1);
  return scene;
}
export function initForestMap(canvas, {initialX=START_X,onPosition=()=>{}}={}) {
  const ctx=canvas.getContext('2d'); if(!ctx)return;
  const W=WORLD_WIDTH,H=WORLD_HEIGHT,scene=buildForestLandscape();
  // Side-scrolling camera: the viewport is never wide enough to reveal two stops.
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let pos=Math.max(16,Math.min(W-16,initialX)), direction=0, facing=1, last=0, target=null;
  let viewport, cameraX=0, scaled=null;
  function resize(){
    const width=Math.max(1,Math.round(canvas.clientWidth||innerWidth)),height=Math.max(1,Math.round(canvas.clientHeight||innerHeight));
    viewport=cameraViewport(width,height);
    canvas.width=width;canvas.height=height;ctx.imageSmoothingEnabled=false;
    cameraX=cameraTargetX(pos,viewport.viewW);
    // Rasterize at the viewport's pixel scale once. Each frame then pans whole screen pixels,
    // not coarse world pixels, avoiding visible stepping while preserving crisp pixel shapes.
    scaled=null;
    if(viewport.scaledWidth<=16000&&viewport.scaledWidth*viewport.scaledHeight<=16000000){
      scaled=document.createElement('canvas');scaled.width=viewport.scaledWidth;scaled.height=viewport.scaledHeight;
      const layer=scaled.getContext('2d');layer.imageSmoothingEnabled=false;
      layer.drawImage(scene,0,0,scaled.width,scaled.height);
    }
  }
  resize();window.addEventListener('resize',resize);
  function draw(time) {
    const dt=last?Math.min(2,(time-last)/1000):0;last=time;
    if(target!==null){direction=Math.sign(target-pos);if(direction)facing=direction;pos=advancePosition(pos,target,dt);if(pos===target){target=null;direction=0;}}
    else if(direction){facing=direction;pos=Math.max(16,Math.min(W-16,pos+direction*WALK_SPEED*dt));}
    const {scaleX,scaleY,viewW,viewH,y:cameraY,scaledWidth,scaledHeight}=viewport;
    const nextX=cameraTargetX(pos,viewW);
    cameraX+= (nextX-cameraX)*(1-Math.exp(-dt*14));
    if(Math.abs(nextX-cameraX)<.12)cameraX=nextX;
    const ox=Math.round(cameraX*scaleX),oy=Math.round(cameraY*scaleY);
    if(scaled)ctx.drawImage(scaled,ox,oy,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
    else ctx.drawImage(scene,-ox,-oy,scaledWidth,scaledHeight);
    const x=pos*scaleX-ox,y=trailY(pos)*scaleY-oy,step=direction?Math.floor(time/85)%2:0;
    const rect=(a,b,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x+(facing===1?a:-a-w)*scaleX),Math.round(y+b*scaleY),Math.ceil(w*scaleX),Math.ceil(h*scaleY));};
    rect(-5,3,11,3,'#52604488');rect(-3,-3+step,3,7,'#4c4738');rect(1,-3+(1-step),3,7,'#4c4738');
    rect(-5,-10,10,10,'#b47c44');rect(-3,-10,7,8,'#e2b45d');rect(-6,-9,3,6,'#6f6840');
    rect(-3,-17,7,8,'#edd0a0');rect(-5,-19,11,4,'#654e36');rect(-3,-21,7,3,'#8e7044');rect(2,-14,1,1,'#46382d');
    if(!reduced.matches){for(let i=0;i<Math.ceil(W/37);i++){
      const mote=fireflyPosition(i,time),px=mote.x*scaleX-ox,py=mote.y*scaleY-oy;
      if(px < -2*scaleX || px > canvas.width || py < -2*scaleY || py > canvas.height) continue;
      ctx.fillStyle=i%2?'#f6df9b99':'#e7ebacaa';ctx.fillRect(Math.round(px),Math.round(py),Math.ceil(2*scaleX),Math.ceil(2*scaleY));
    }}
    onPosition(pos);
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  return {
    move(dir){target=null;direction=dir;},
    stop(){direction=0;target=null;},
    strollTo(x){target=Math.max(16,Math.min(W-16,x));},
    get position(){return pos;}
  };
}
