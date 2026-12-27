// Original low-resolution pixel backgrounds: each learning room belongs to the same forest.
function makeScene(width,height,kind){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const g=canvas.getContext('2d');g.imageSmoothingEnabled=false;
 let seed=kind==='cinema'?23:93;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
 const r=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
 const tree=(x,y,s=1)=>{const b=(a,d,w,h,c)=>r(x+a*s,y+d*s,w*s,h*s,c);b(-3,-20,6,21,'#6b5138');b(-1,-18,2,17,'#a27b52');for(let i=0;i<4;i++){const w=12+i*10,t=-55+i*10;b(-w/2,t,w,15,'#254e3b');b(-w/2+2,t+1,w-4,11,'#3f7050');b(-w/2+3,t+2,w*.48,7,'#65955c');b(-w/2+4,t+2,w*.33,2,'#8ba96b');}};
 const flower=(x,y)=>{const c=['#f5cd7b','#e9a4b7','#f2f0c8','#bdafe2'][Math.floor(random()*4)];r(x,y,1,5,'#486c3e');r(x-2,y-1,5,2,c);r(x,y-3,2,5,c);r(x,y,1,1,'#fff2bd');r(x-2,y+3,2,1,'#6f9b55');};
 const shrub=(x,y)=>{r(x-6,y-5,12,5,'#315c43');r(x-4,y-8,8,6,'#659451');r(x-2,y-7,4,2,'#9bb46a');};
 const W=width,H=height;
 if(kind==='cinema'){
   r(0,0,W,H,'#3a3028');
   // Warm cabin timber, glowing sconces, and stepped rows of seats.
   for(let y=0;y<H*.72;y+=12){r(0,y,W,11,y%24?'#5e4837':'#654c37');r(0,y,W,2,'#3b3027');r(0,y+2,W,1,'#795a40');for(let x=(y%24)*4;x<W;x+=80)r(x,y,2,12,'#47372b');}
   r(0,0,W,11,'#2b2722');r(0,11,W,4,'#a48257');r(0,Math.round(H*.71),W,3,'#b18d62');
   r(0,H*.72,W,H*.28,'#6e4b35');for(let y=H*.72;y<H;y+=9)r(0,y,W,1,'#47382a');
   for(let x=8;x<W;x+=32)r(x,H*.72,1,H*.28,'#4b382a');
   for(const side of [0,1]){
     const base=side?W-59:0;
     r(base,0,59,H*.72,'#4d302d');
     for(let i=0;i<6;i++){r(base+i*10,0,6,H*.72,'#73443c');r(base+i*10+2,0,2,H*.72,'#895549');}
     r(base,0,59,8,'#342c24');r(base,H*.45,59,4,'#c6a06b');
     const x=side?W-78:78;r(x-4,65,8,22,'#392d24');r(x-7,63,14,11,'#a87b48');r(x-5,65,10,7,'#efd38c');r(x-3,65,6,5,'#fae5b0');r(x-2,76,4,5,'#b59057');
   }
   for(let row=0;row<3;row++){const y=H-49+row*18;for(let x=15;x<W;x+=38){if(Math.abs(x-W/2)<40)continue;r(x,y,29,16,'#3d2e29');r(x+2,y-3,25,11,'#86574b');r(x+4,y-3,21,3,'#b67a65');r(x+1,y+9,27,3,'#574036');r(x+2,y+12,4,5,'#392f29');r(x+23,y+12,4,5,'#392f29');}}
 }else{
   // Canopy around a cleared woodland estate / training yard.
   r(0,0,W,H,'#b8cbb0');r(0,H*.19,W,H*.81,'#91a66a');
   r(0,H*.11,W,H*.11,'#abc09b');r(W*.83,11,22,22,'#efd698');r(W*.83+3,8,16,28,'#efd698');
   for(let i=0;i<W/7;i++)tree(i*7,H*.26+random()*13,.52+random()*.36);
   for(let i=0;i<W*H/28;i++){let x=random()*W,y=H*.25+random()*H*.75;r(x,y,1+random()*2,1,['#789455','#a9b97c','#a0b276','#698a56'][i%4]);}
   if(kind==='battle'){
     const left=W*.12,top=H*.28,aw=W*.76,ah=H*.64;
     r(left-5,top-5,aw+10,ah+10,'#526e4d');r(left,top,aw,ah,'#a48b5c');r(left+8,top+8,aw-16,ah-16,'#dbc89a');r(left+11,top+10,aw-22,ah-20,'#e5d2a7');
     for(let i=0;i<1700;i++){const x=left+12+random()*(aw-25),y=top+12+random()*(ah-24);r(x,y,1+random()*2,1,i%2?'#d3bd91':'#eddbb1');}
     for(let x=left;x<left+aw;x+=10){for(const y of [top,top+ah-8]){r(x,y,9,8,'#88836a');r(x,y,9,2,'#c5bb9a');}}
     for(let y=top;y<top+ah;y+=10){r(left,y,8,9,'#83765e');r(left+aw-8,y,8,9,'#83765e');}
     for(const x of [left+5,left+aw-21]){r(x,top-35,3,42,'#634e35');r(x-1,top-36,5,3,'#e9c97d');r(x+3,top-33,18,23,'#9b5745');r(x+5,top-31,14,3,'#c6815e');r(x+10,top-25,5,9,'#e5c580');}
     for(let i=0;i<10;i++){let x=i%2?random()*left:W-left+random()*left;tree(x,H*.48+random()*H*.4,.8+random()*.42);}
   }else{
     // The estate's lawn, orchard, paths and flower borders.
     const l=W*.15,t=H*.31,w=W*.70,h=H*.58;
     r(l-12,t-11,w+24,h+22,'#728d54');r(l,t,w,h,'#c1d193');r(l+5,t+4,w-10,h-8,'#cbdba3');
     r(W*.49,t,Math.max(12,W*.035),h,'#e5d2a3');r(l,H*.76,w,9,'#e5d2a3');
     for(let x=l;x<l+w;x+=10){r(x,t,2,8,'#b69a66');r(x,t+h-7,2,8,'#b69a66');}r(l,t+4,w,2,'#d7be86');r(l,t+h-3,w,2,'#d7be86');
     for(let y=t;y<t+h;y+=10){r(l,y,3,7,'#bd9f6c');r(l+w,y,3,7,'#bd9f6c');}r(l+1,t,2,h,'#d7be86');r(l+w+1,t,2,h,'#d7be86');
     for(let i=0;i<240;i++){const x=random()*W,y=H*.33+random()*H*.66;if(x<l+20||x>l+w-20||y>H*.83)flower(x,y);else if(i%8===0)flower(x,y);}
     for(let i=0;i<28;i++){const x=i%2?random()*l:W-l+random()*l,y=H*.41+random()*H*.56;tree(x,y,.55+random()*.52);if(i%3===0)shrub(x+5,y+4);}
     for(const x of [W*.23,W*.77]){for(let j=0;j<3;j++){r(x-18,H*.64+j*12,36,9,'#8d6d45');r(x-16,H*.65+j*12,32,5,'#ac8551');for(let k=0;k<5;k++){r(x-14+k*6,H*.64+j*12,3,6,'#527e43');r(x-15+k*6,H*.64+j*12,5,2,'#9ab85e');}}}
   }
 }
 return canvas;
}
function render(canvas,kind){
 const g=canvas.getContext('2d');if(!g)return;
 const W=600,H=324;
 canvas.width=W;canvas.height=H;g.imageSmoothingEnabled=false;
 const scene=makeScene(W,H,kind);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function frame(t){
   g.drawImage(scene,0,0);
   if(kind==='estate'&&!reduced.matches){
     const colors=['#f6d990','#eeb3cb','#e0d4f2','#f9e8c3','#f3bf7c'];
     for(let i=0;i<9;i++){const phase=t/2800+i*1.73;const x=24+((i*73+Math.sin(phase)*34+t/90)% (W-48)),y=H*.4+(i*27)%(H*.52)+Math.cos(phase*2)*9;const flap=Math.floor(t/130+i)%2;g.fillStyle=colors[i%colors.length];g.fillRect(Math.round(x-2-flap),Math.round(y-2),2+flap,3);g.fillRect(Math.round(x+1),Math.round(y-2),2+flap,3);g.fillStyle='#594d43';g.fillRect(Math.round(x),Math.round(y-1),1,3);}
     if(!document.hidden)requestAnimationFrame(frame);
   }
 }
 frame(performance.now());
 if(kind==='estate')document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!reduced.matches)requestAnimationFrame(frame);});
}
for(const c of document.querySelectorAll('canvas[data-location-scene]'))render(c,c.dataset.locationScene);
