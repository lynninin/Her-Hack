import {springState,collisionState} from './mechanics.js';
import {energyState} from './energyModel.js';
import {projectileState,pendulumState,waveState} from './kinematics.js';
import {renderFlow,renderBars} from './semanticDiagram.js';
// Program-owned SVG diagrams. Inputs are equations, matrices and physical
// quantities, never SVG markup or screen coordinates supplied by a model.
import {sampleFunction,vectorResult,motionState,rollingState} from './diagramMath.js';
const NS='http://www.w3.org/2000/svg', ink='#284b36', muted='#78917a', sage='#78917a', accent='#4c4235';
const fmt=n=>String(Number(n.toPrecision(4))).replace('-','−');
const el=(tag,attrs={},label)=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(label!==undefined)e.textContent=label;return e};
const line=(x1,y1,x2,y2,color=muted,w=1.5)=>el('line',{x1,y1,x2,y2,stroke:color,'stroke-width':w,'stroke-linecap':'round'});
const text=(x,y,label,color=ink,size=15,anchor='middle')=>el('text',{x,y,fill:color,'font-size':size,'text-anchor':anchor,'dominant-baseline':'middle'},label);
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function canvas(content,label){
 const svg=el('svg',{viewBox:'0 0 640 300',role:'img','aria-label':label,class:'scientific-diagram'});
 content.append(svg);return svg;
}
function grid(svg,xmin,xmax,ymin,ymax){
 const L=58,R=600,T=18,B=260;
 const x=v=>L+(v-xmin)/(xmax-xmin)*(R-L),y=v=>B-(v-ymin)/(ymax-ymin)*(B-T);
 svg.append(el('rect',{x:L,y:T,width:R-L,height:B-T,rx:5,fill:'#fff9e8','fill-opacity':.85,stroke:'#aab78c'}));
 for(let i=0;i<=4;i++){
  const xv=xmin+(xmax-xmin)*i/4,yv=ymin+(ymax-ymin)*i/4;
  svg.append(line(x(xv),T,x(xv),B,'#cbd5bc',1),line(L,y(yv),R,y(yv),'#cbd5bc',1),text(x(xv),B+17,fmt(xv),ink,12),text(L-8,y(yv),fmt(yv),ink,12,'end'));
 }
 const ax=clamp(x(0),L,R),ay=clamp(y(0),T,B);
 svg.append(line(L,ay,R,ay,muted,2),line(ax,T,ax,B,muted,2),text(R+13,ay,'x',ink,14),text(ax,T-8,'y',ink,14));
 return {x,y};
}
function vectorArrow(svg,x1,y1,x2,y2,color,width=3){
 const shaft=line(x1,y1,x2,y2,color,width),head=el('polygon',{fill:color});svg.append(shaft,head);
 const update=(a,b,c,d)=>{
   const dx=c-a,dy=d-b,l=Math.hypot(dx,dy);if(l<.01){shaft.setAttribute('visibility','hidden');head.setAttribute('visibility','hidden');return}
   shaft.setAttribute('visibility','visible');head.setAttribute('visibility','visible');
   for(const [k,v] of Object.entries({x1:a,y1:b,x2:c,y2:d}))shaft.setAttribute(k,v);
   const ux=dx/l,uy=dy/l,tip=Math.min(12,l*.35);
   head.setAttribute('points',[[c,d],[c-tip*ux+tip*.46*uy,d-tip*uy-tip*.46*ux],[c-tip*ux-tip*.46*uy,d-tip*uy+tip*.46*ux]].map(p=>p.join(',')).join(' '));
 };
 update(x1,y1,x2,y2);return update;
}
function plot(content,p){
 const d=p.data,s=sampleFunction(d.expression,d.xMin,d.xMax);
 if(!s)return null;
 const svg=canvas(content,'Computed function graph: '+d.expression),{x,y}=grid(svg,s.xMin,s.xMax,s.yMin,s.yMax);
 for(const segment of s.segments)svg.append(el('polyline',{points:segment.map(q=>x(q.x)+','+y(q.y)).join(' '),fill:'none',stroke:ink,'stroke-width':3.4,'stroke-linecap':'round','stroke-linejoin':'round'}));
 const dot=el('circle',{r:5,fill:accent,stroke:'#fff9e8','stroke-width':2});svg.append(dot);
 const pts=s.segments.flat(),readout=text(330,295,'',ink,13);svg.append(readout);
 return f=>{const q=pts[Math.min(pts.length-1,Math.floor(f*(pts.length-1)))];dot.setAttribute('cx',x(q.x));dot.setAttribute('cy',y(q.y));readout.textContent='x = '+fmt(q.x)+'    y = '+fmt(q.y)};
}
function vectors(content,p){
 const a=p.data.vector,b=vectorResult(p.data.matrix,a);if(!b)return null;
 const bound=Math.max(1,...a.map(Math.abs),...b.map(Math.abs))*1.2;
 // equal physical units per screen pixel: wide graph has wider x interval.
 const svg=canvas(content,'Matrix transformation from '+a.join(', ')+' to '+b.join(', ')),{x,y}=grid(svg,-bound*2.24,bound*2.24,-bound,bound);
 vectorArrow(svg,x(0),y(0),x(a[0]),y(a[1]),sage,3);
 const update=vectorArrow(svg,x(0),y(0),x(a[0]),y(a[1]),accent,4);
 const target=el('circle',{cx:x(b[0]),cy:y(b[1]),r:5,fill:accent});svg.append(target);
 svg.append(text(165,288,'Original ('+a.map(fmt).join(', ')+')',sage,14),text(470,288,'Transformed ('+b.map(fmt).join(', ')+')',accent,14));
 return f=>update(x(0),y(0),x(a[0]+(b[0]-a[0])*f),y(a[1]+(b[1]-a[1])*f));
}
function motion(content,p){
 const d=p.data,svg=canvas(content,'Block motion governed by net force and mass');
 const stats=Array.from({length:81},(_,i)=>motionState(d,i/80)),min=Math.min(0,...stats.map(z=>z.x)),max=Math.max(0,...stats.map(z=>z.x));
 // Shared scale for ordinary examples, shrink only when a large distance
 // would exceed the stage. Track and force arrows remain inside the screen.
 const scale=Math.min(38,260/Math.max(1,max-min));
 const base=320-(min+max)*scale/2,ground=210;
 svg.append(line(42,ground,598,ground,'#879672',3));
 for(let i=0;i<7;i++)svg.append(line(70+i*85,ground,70+i*85,ground+9,'#879672',1.5));
 const ghost=el('rect',{x:base-28,y:ground-49,width:56,height:48,rx:4,fill:'none',stroke:'#b3b99a','stroke-dasharray':'4 4'});
 svg.append(ghost);
 const block=el('g');block.append(el('rect',{x:-29,y:ground-50,width:58,height:49,rx:5,fill:'#d9c79c',stroke:'#6b7355','stroke-width':2}),text(0,ground-25,'Block',ink,13));
 svg.append(block);
 const forceScale=85/Math.max(1,d.left,d.right);
 const left=vectorArrow(block,-29,ground-25,-29-d.left*forceScale,ground-25,sage),right=vectorArrow(block,29,ground-25,29+d.right*forceScale,ground-25,ink);
 block.append(text(-49-d.left*forceScale/2,ground-64,fmt(d.left)+' N',sage,13),text(49+d.right*forceScale/2,ground-64,fmt(d.right)+' N',ink,13));
 const t=text(110,48,'',ink,16),v=text(320,48,'',ink,16),a=text(526,48,'',ink,16),distance=text(320,244,'',ink,14);
 svg.append(t,v,a,distance);
 return f=>{const s=motionState(d,f);block.setAttribute('transform','translate('+(base+s.x*scale)+' 0)');t.textContent='t = '+fmt(s.t)+' s';v.textContent='v = '+fmt(s.v)+' m/s';a.textContent='a = '+fmt(s.a)+' m/s²';distance.textContent='Δx = '+fmt(s.x)+' m';};
}
function rolling(content,p){
 const d=p.data,svg=canvas(content,'Rolling race: two objects accelerate down identical inclines');
 const names={disk:'Solid disk',hoop:'Thin hoop',sphere:'Solid sphere'};
 const colors=['#3b7862','#627d47'];
 const shapes=[d.first,d.second],r=17,run=420,drop=Math.min(70,run*Math.tan(d.angle*Math.PI/180)*.31);
 // The two lanes share the same projected geometry and visual time scale.
 const updates=shapes.map((shape,i)=>{
  const y0=47+i*121, x0=85, x1=x0+run, y1=y0+drop;
  svg.append(text(12,y0-20,names[shape],colors[i],15,'start'),
    el('path',{d:'M '+(x0-23)+' '+(y0-3)+' L '+x1+' '+y1+' L 575 '+y1,fill:'none',stroke:'#7f8869','stroke-width':4,'stroke-linecap':'round'}),
    line(x1,y1-34,x1,y1+6,'#81664b',1.5),text(565,y1-12,'Finish','#73563e',12));
  const angle=Math.atan2(drop,run),cx=x0+r*Math.sin(angle),cy=y0-r*Math.cos(angle);
  const g=el('g'),wheel=el('g');
  wheel.append(el('circle',{r,fill:shape==='hoop'?'#fff6df':colors[i],stroke:colors[i],'stroke-width':shape==='hoop'?7:2}),
    line(0,0,r-3,0,shape==='hoop'?colors[i]:'#fff5d6',2.4),
    el('circle',{r:2.8,fill:'#fff5d6'}));
  if(shape==='sphere')wheel.append(el('ellipse',{rx:8,ry:r-2,fill:'none',stroke:'#fff5d6','stroke-width':1.2}));
  g.append(wheel);svg.append(g);
  const readout=text(330,y0-20,'',colors[i],12);svg.append(readout);
  const result=rollingState(d,shape,1);
  return f=>{
   const s=rollingState(d,shape,f),progress=s.x/d.length;
   g.setAttribute('transform','translate('+(cx+run*progress)+' '+(cy+drop*progress)+')');
   wheel.setAttribute('transform','rotate('+(s.rotation*180/Math.PI)+')');
   readout.textContent='a = '+fmt(s.a)+' m/s²   ·   '+(progress>=.999?'Arrived '+fmt(result.finish)+' s':'v = '+fmt(s.v)+' m/s');
  }
 });
 const caption=text(320,286,'',ink,14);svg.append(caption);
 return f=>{
  const progress=d.phase==='start'?0:d.phase==='finish'?1:f;
  updates.forEach(update=>update(progress));
  const time=Math.max(...shapes.map(s=>rollingState(d,s,1).finish))*progress;
  caption.textContent='Elapsed '+fmt(time)+' s  ·  Same slope, no slipping';
 };
}
function projectile(content,p){
 const d=p.data,s=projectileState(d,1),svg=canvas(content,'Calculated projectile trajectory with velocity and gravity');
 const L=52,R=403,B=244,T=50,x=v=>L+v/s.range*(R-L),y=v=>B-v/Math.max(.1,s.peak)*(B-T-30);
 svg.append(line(L,B,R+10,B,ink,2),line(L,B,L,T,ink,2),text(R+9,B+15,'x',ink,13),text(L-12,T,'y',ink,13));
 const points=Array.from({length:101},(_,i)=>projectileState(d,i/100));
 svg.append(el('polyline',{points:points.map(q=>x(q.x)+','+y(q.y)).join(' '),fill:'none',stroke:'#497957','stroke-width':3,'stroke-dasharray':'5 4'}));
 const apexF=clamp(d.speed*Math.sin(d.angle*Math.PI/180)/(9.81*s.end),0,1),ap=projectileState(d,apexF);
 svg.append(line(x(ap.x),y(ap.y),x(ap.x),B,'#78917a',1),text(x(ap.x),y(ap.y)-22,'Apex',ink,14));
 const vx=vectorArrow(svg,0,0,0,0,ink),vy=vectorArrow(svg,0,0,0,0,'#627d47'),g=vectorArrow(svg,0,0,0,0,accent);
 const dot=el('circle',{r:6,fill:accent,stroke:'#fff8e3','stroke-width':2});svg.append(dot);
 svg.append(line(435,36,435,263,'#aab78c',1),text(533,49,'Velocity',ink,16),text(533,94,'vₓ: constant',ink,15));
 const vlabel=text(533,125,'',ink,15),glabel=text(533,191,'aᵧ = −g ↓',accent,16);svg.append(vlabel,text(533,160,'Acceleration',accent,16),glabel,text(533,221,'aₓ = 0',accent,14));
 return f=>{const q=projectileState(d,d.phase==='apex'?apexF:d.phase==='landing'?apexF+(1-apexF)*f:f),px=x(q.x),py=y(q.y);
 dot.setAttribute('cx',px);dot.setAttribute('cy',py);
 vx(px,py,px+37,py);vy(px,py,px,py-35*q.vy/d.speed);g(px-13,py,px-13,py+48);
 vlabel.textContent=Math.abs(q.vy)<1e-7?'vᵧ = 0':q.vy>0?'vᵧ > 0 ↑':'vᵧ < 0 ↓';
 };
}
function spring(content,p){
 const svg=canvas(content,'Two spring oscillators with identical spring constant and mass; energy ratio four to one');
 const updates=[1,2].map((a,i)=>{
  const yy=74+i*125,center=218;
  svg.append(text(100,yy-43,i?'2A':'A',ink,17),line(42,yy,42,yy+32,ink,3),line(center,yy-25,center,yy+25,muted,1));
  const coil=el('polyline',{fill:'none',stroke:ink,'stroke-width':2.8,'stroke-linejoin':'round'}),block=el('rect',{width:32,height:31,y:yy-15,rx:4,fill:i?'#627d47':'#497957',stroke:ink,'stroke-width':2});
  svg.append(coil,block,line(center-48*a,yy+33,center+48*a,yy+33,muted,1),text(center,yy+47,i?'Amplitude 2A':'Amplitude A',ink,12));
  const barX=411,barY=yy-15,full=168;
  svg.append(el('rect',{x:barX,y:barY,width:full,height:30,rx:4,fill:'#e3e9d5',stroke:'#879672'}));
  const pe=el('rect',{x:barX,y:barY,height:30,fill:'#78917a'}),ke=el('rect',{y:barY,height:30,fill:'#345f43'});svg.append(pe,ke,text(495,yy+32,i?'4E':'E',ink,16));
  return f=>{const q=springState(f,a),bx=center+q.x*48;block.setAttribute('x',bx-16);
   const end=bx-16,points=[[42,yy],...Array.from({length:19},(_,n)=>[52+(end-62)*n/18,yy+(n%2?9:-9)]),[end,yy]];coil.setAttribute('points',points.map(pt=>pt.join(',')).join(' '));
   const u=full*q.potential/4,k=full*q.kinetic/4;pe.setAttribute('width',u);ke.setAttribute('x',barX+u);ke.setAttribute('width',k);
  };
 });
 svg.append(text(495,19,'Total energy',ink,15),text(495,273,'Sage: U    Green: K',ink,13));
 return f=>updates.forEach(update=>update(p.data.phase==='compare'?0:f));
}
function collision(content,p){
 const d=p.data,svg=canvas(content,'Equal mass elastic collision: first stops, second moves');
 const B=166,impact=326;
 const ramp=d.ramp?[[48,63],[204,B],[594,B]]:[[48,B],[594,B]];
 svg.append(el('polyline',{points:ramp.map(v=>v.join(',')).join(' '),fill:'none',stroke:ink,'stroke-width':3,'stroke-linejoin':'round'}));
 const body=(name,color)=>{const g=el('g');g.append(el('rect',{x:-22,y:-33,width:44,height:32,rx:3,fill:color,stroke:ink,'stroke-width':2}),text(0,-17,name,'#fff9e8',14));svg.append(g);return g};
 const first=body('m₁','#497957'),second=body('m₂','#4c4235');
 const a1=vectorArrow(svg,0,0,0,0,ink),a2=vectorArrow(svg,0,0,0,0,accent);
 const labels=[text(205,232,'',ink,15),text(441,232,'',ink,15)];svg.append(...labels,text(320,271,'Momentum and kinetic energy unchanged at impact',ink,13));
 return f=>{const q=collisionState(f,d.phase),z=d.phase==='approach'?f*f:1,x1=58+(impact-58)*z,y1=d.ramp&&x1<204?63+(B-63)*(x1-48)/156:B,x2=impact+44+(d.phase==='depart'?180*f:0);
 first.setAttribute('transform','translate('+x1+' '+y1+')');second.setAttribute('transform','translate('+x2+' '+B+')');
 a1(x1,y1-52,x1+45*q.first*(d.phase==='approach'?f:1),y1-52);a2(x2,B-52,x2+45*q.second,B-52);
 labels[0].textContent='v₁ = '+(q.first?'v':'0');labels[1].textContent='v₂ = '+(q.second?'v':'0');
 };
}
function scatter(content,p){
 const svg=canvas(content,'Elastic glancing collision; perpendicular momentum vectors'),cx=315,cy=148;
 const a=Math.PI/6,scale=205,A=[scale*Math.cos(a)**2,-scale*Math.cos(a)*Math.sin(a)],B=[scale*Math.sin(a)**2,scale*Math.sin(a)*Math.cos(a)];
 const before=p.data.phase==='before';
 svg.append(line(75,cy,565,cy,muted,1));
 if(before){
  const m1=el('circle',{r:17,fill:'#497957',stroke:ink,'stroke-width':2}),m2=el('circle',{cx,cy,r:17,fill:'#4c4235',stroke:ink,'stroke-width':2});svg.append(m1,m2,text(cx,cy-38,'m₂ at rest',ink,15));
  const arrow=vectorArrow(svg,80,cy-28,150,cy-28,ink);
  return f=>{const x=85+190*f;m1.setAttribute('cx',x);m1.setAttribute('cy',cy);arrow(x,cy-28,x+70,cy-28)};
 }
 const arrowA=vectorArrow(svg,cx,cy,cx+A[0],cy+A[1],ink,3),arrowB=vectorArrow(svg,cx,cy,cx+B[0],cy+B[1],accent,3);
 const result=vectorArrow(svg,cx,cy,cx+scale,cy,'#627d47',2);
 svg.append(text(cx+A[0]+24,cy+A[1]-13,'p₁',ink,16),text(cx+B[0]+15,cy+B[1]+18,'p₂',accent,16),text(cx+scale+17,cy-13,'p',ink,16));
 if(p.data.phase==='angle'){
  const h=24,u=[Math.cos(a),-Math.sin(a)],v=[Math.sin(a),Math.cos(a)];
  svg.append(el('polyline',{points:[[cx+h*u[0],cy+h*u[1]],[cx+h*(u[0]+v[0]),cy+h*(u[1]+v[1])],[cx+h*v[0],cy+h*v[1]]].map(z=>z.join(',')).join(' '),fill:'none',stroke:ink,'stroke-width':2}),text(cx+57,cy+22,'90°',ink,14));
 }else{
  const aGuide=line(cx+A[0],cy+A[1],cx+scale,cy,muted,2),bGuide=line(cx+B[0],cy+B[1],cx+scale,cy,muted,2);
  aGuide.setAttribute('stroke-dasharray','4 4');bGuide.setAttribute('stroke-dasharray','4 4');svg.append(aGuide,bGuide);
 }
 svg.append(el('circle',{cx,cy,r:5,fill:ink}),text(320,280,'Illustrative scattering angle; the two momenta are perpendicular.',ink,14));
 return ()=>{};
}
function pendulum(content,p){
 const d=p.data,svg=canvas(content,'Small angle pendulum oscillation'),px=320,py=32,L=205;
 const equilibrium=line(px,py,px,py+L,muted,1);equilibrium.setAttribute('stroke-dasharray','5 4');svg.append(equilibrium,line(260,py,380,py,ink,4));
 const rope=line(px,py,px,py+L,ink,3),bob=el('circle',{r:18,fill:accent,stroke:ink,'stroke-width':2}),readout=text(320,280,'',ink,14);svg.append(rope,bob,readout);
 return f=>{const q=pendulumState(d,f),bx=px+L*Math.sin(q.theta),by=py+L*Math.cos(q.theta);rope.setAttribute('x2',bx);rope.setAttribute('y2',by);bob.setAttribute('cx',bx);bob.setAttribute('cy',by);readout.textContent='θ = '+fmt(q.theta*180/Math.PI)+'°   ·   t = '+fmt(q.t)+' s   ·   T ≈ '+fmt(q.period)+' s'};
}
function wave(content,p){
 const d=p.data,svg=canvas(content,'Travelling wave and fixed particle'),{x,y}=grid(svg,0,2*d.wavelength,-d.amplitude*1.4,d.amplitude*1.4);
 const curve=el('polyline',{fill:'none',stroke:greenColor(),'stroke-width':3}),dot=el('circle',{r:6,fill:accent,stroke:'#fff8e3','stroke-width':2}),fixed=d.wavelength*.75;
 const guide=line(x(fixed),18,x(fixed),260,muted,2);guide.setAttribute('stroke-dasharray','4 4');svg.append(curve,guide,dot);
 const readout=text(320,292,'',ink,13);svg.append(readout);
 return f=>{const pts=Array.from({length:151},(_,i)=>{const z=2*d.wavelength*i/150;return x(z)+','+y(waveState(d,z,f).y)});curve.setAttribute('points',pts.join(' '));const q=waveState(d,fixed,f);dot.setAttribute('cx',x(fixed));dot.setAttribute('cy',y(q.y));readout.textContent='t = '+fmt(q.t)+' s   ·   Wave speed = '+fmt(q.speed)+' m/s'};
}
// Physical motion and energy bars are driven by the same computed state.
function energy(content,p){
 const d=p.data,svg=canvas(content,'Gravitational energy conversion: moving block and conserved energy');
 const {total}=energyState(d,0),left=56,right=d.angle===90?56:302,top=44,bottom=223;
 svg.append(line(26,bottom,330,bottom,muted,2),line(left,top,right,bottom,ink,3));
 const hguide=line(24,top,24,bottom,muted,1.5);hguide.setAttribute('stroke-dasharray','4 4');svg.append(hguide);
 const body=el('circle',{r:13,fill:'#497957',stroke:ink,'stroke-width':2});svg.append(body);
 const h=text(178,253,'',ink,13),v=text(178,276,'',ink,13);svg.append(h,v);
 svg.append(text(476,19,'Mechanical energy',ink,15));
 const columns=[{x:401,color:'#78917a',label:'Potential'},{x:503,color:'#345f43',label:'Kinetic'}];
 const bars=columns.map(c=>{
  const bar=el('rect',{x:c.x,y:202,width:68,height:0,rx:3,fill:c.color});
  svg.append(el('rect',{x:c.x,y:40,width:68,height:162,rx:3,fill:'#e3e9d5',stroke:'#9eab86'}),bar,text(c.x+34,220,c.label,ink,12));
  const value=text(c.x+34,238,'',ink,12);svg.append(value);return {bar,value};
 });
 const totalLabel=text(486,267,'Total = '+fmt(total)+' J',ink,14);svg.append(totalLabel);
 return f=>{
  const q=energyState(d,f),x=left+(right-left)*q.position,y=top+(bottom-top)*q.position;
  body.setAttribute('cx',x);body.setAttribute('cy',y-14);
  h.textContent='h = '+fmt(q.h)+' m';v.textContent='v = '+fmt(q.v)+' m/s';
  [q.potential,q.kinetic].forEach((value,i)=>{const height=162*clamp(value/total,0,1);bars[i].bar.setAttribute('height',height);bars[i].bar.setAttribute('y',202-height);bars[i].value.textContent=fmt(value)+' J'});
 };
}
function greenColor(){return '#497957'}
export function renderScientificDiagram(content,panel){
 const render={plot,vectors,motion,rolling,projectile,pendulum,wave,energy,spring,collision,scatter,flow:renderFlow,bars:renderBars}[panel.kind==='vector'?'vectors':panel.kind];
 return render?.(content,panel)||null;
}
