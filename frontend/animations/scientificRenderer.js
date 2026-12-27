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
 const d=p.data,s=projectileState(d,1),svg=canvas(content,'Calculated projectile trajectory');
 const {x,y}=grid(svg,0,s.range*1.12,0,Math.max(.1,s.peak)*1.25);
 const points=Array.from({length:101},(_,i)=>projectileState(d,i/100));
 svg.append(el('polyline',{points:points.map(q=>x(q.x)+','+y(q.y)).join(' '),fill:'none',stroke:muted,'stroke-width':2,'stroke-dasharray':'5 4'}));
 const dot=el('circle',{r:6,fill:accent,stroke:'#fff8e3','stroke-width':2});svg.append(dot);
 const readout=text(320,292,'',ink,13);svg.append(readout);
 return f=>{const q=projectileState(d,f);dot.setAttribute('cx',x(q.x));dot.setAttribute('cy',y(q.y));readout.textContent='t = '+fmt(q.t)+' s   ·   vₓ = '+fmt(q.vx)+' m/s   ·   vᵧ = '+fmt(q.vy)+' m/s'};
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
 const render={plot,vectors,motion,rolling,projectile,pendulum,wave,energy,flow:renderFlow,bars:renderBars}[panel.kind==='vector'?'vectors':panel.kind];
 return render?.(content,panel)||null;
}
