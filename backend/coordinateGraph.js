// A single real mathematical coordinate system, shared by every function,
// tangent, secant and area. Gemini supplies quantities, not screen geometry.
import {parse,val,derivative} from '../frontend/shared/mathExpression.js';
const ink='#294c38',sage='#71936b',gold='#a99258';
const valid=n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=1e5;
const fmt=n=>String(Number(n.toPrecision(4))).replace(/^-/, '−');
const line=(id,a,b,color=ink,strokeWidth=2)=>({id,type:'line',position:a,dimensions:{dx:b.x-a.x,dy:b.y-a.y,strokeWidth},color});
const label=(id,p,text)=>({id,type:'text',position:p,dimensions:{fontSize:18},color:ink,label:text});
const path=(id,points,color=ink,fillOpacity=0)=>({id,type:'polyline',position:{x:0,y:0},dimensions:{points,strokeWidth:3,fillOpacity},color});
const dot=(id,p,color=ink)=>({id,type:'circle',position:p,dimensions:{radius:5},color});
const sample=(a,b,n,fn)=>Array.from({length:n},(_,i)=>fn(a+(b-a)*i/(n-1)));
const timeValue=(v,t)=>valid(v)?v:Array.isArray(v)&&v.length===2&&v.every(valid)?v[0]+(v[1]-v[0])*t:NaN;
export function coordinateGraphFrames(graph){
 const {expression,xMin,xMax,yMin,yMax}=graph||{};
 if(typeof expression!=='string'||expression.length>100||![xMin,xMax,yMin,yMax].every(valid)||xMax<=xMin||yMax<=yMin||xMax-xMin<.001||yMax-yMin<.001)throw Error('Graph requires a valid function and numeric x/y domain');
 const ast=parse(expression,{simplify:false}),evaluate=x=>val(ast,x);
 const other=typeof graph.referenceExpression==='string'&&graph.referenceExpression.length<=100?parse(graph.referenceExpression,{simplify:false}):null;
 const baseline=x=>other?val(other,x):0;
 const overlays=graph.overlays||[];
 if(!Array.isArray(overlays)||overlays.length>4||overlays.some(o=>!['tangent','secant','area','rectangle'].includes(o?.kind)))throw Error('Use supported graph overlays: tangent, secant, area, rectangle');
 const X=x=>122+(x-xMin)*552/(xMax-xMin),Y=y=>350-(y-yMin)*260/(yMax-yMin);
 const p=(x,y)=>({x:X(x),y:Y(y)}),inX=x=>valid(x)&&x>=xMin-1e-8&&x<=xMax+1e-8,inY=y=>valid(y)&&y>=yMin-1e-8&&y<=yMax+1e-8;
 const y0=Math.min(yMax,Math.max(yMin,0)),x0=Math.min(xMax,Math.max(xMin,0));
 const domain=sample(xMin,xMax,97,x=>({x,y:evaluate(x)}));
 const segments=[];let current=[];
 for(const v of domain){
  if(!inY(v.y)||(current.length&&(!inY(evaluate((v.x+current.at(-1).x)/2))||Math.abs(v.y-current.at(-1).y)>.7*(yMax-yMin)))){if(current.length>1)segments.push(current);current=[]}
  if(inY(v.y))current.push(v);
 }
 if(current.length>1)segments.push(current);
 if(!segments.length||segments.length>5)throw Error('Graph domain does not contain a readable function segment');
 const axes=[line('graph_x_axis',p(xMin,y0),p(xMax,y0)),line('graph_y_axis',p(x0,yMin),p(x0,yMax)),label('graph_x_name',{x:710,y:Y(y0)},'x'),label('graph_y_name',{x:X(x0),y:55},'y')];
 // Endpoint and midpoint ticks show the function's actual numerical scale.
 for(const [i,x] of sample(xMin,xMax,3,x=>x).entries()){
  axes.push(line('graph_xtick_'+i,{x:X(x),y:Y(y0)-4},{x:X(x),y:Y(y0)+4}),label('graph_xvalue_'+i,{x:X(x),y:Math.min(390,Y(y0)+23)},fmt(x)));
 }
 for(const [i,y] of sample(yMin,yMax,3,y=>y).entries()){
  if(Math.abs(y-y0)<1e-8)continue;
  axes.push(line('graph_ytick_'+i,{x:X(x0)-4,y:Y(y)},{x:X(x0)+4,y:Y(y)}),label('graph_yvalue_'+i,{x:X(x0)-39,y:Y(y)},fmt(y)));
 }
 const curves=segments.map((seg,i)=>path('graph_curve_'+i,seg.map(v=>p(v.x,v.y))));
 const referencePoints=other?sample(xMin,xMax,97,x=>({x,y:baseline(x)})):[];
 if(other){
  if(referencePoints.some(v=>!inY(v.y))||referencePoints.some((v,i)=>i&&Math.abs(v.y-referencePoints[i-1].y)>.7*(yMax-yMin)))throw Error('Reference function must be continuous and visible across the plotted domain');
  curves.push(path('graph_reference_curve',referencePoints.map(v=>p(v.x,v.y)),gold));
 }
 const names=[label('graph_function_label',{x:400,y:48},'y = '+expression)];
 if(other)names.push(label('graph_reference_label',{x:400,y:76},'y = '+graph.referenceExpression));
 const overlayObjects=(o,i,t)=>{
  const id='graph_overlay_'+o.kind+'_'+i;
  const a=timeValue(o.a,t),b=timeValue(o.b,t);
  let at=timeValue(o.at,t);
  if(o.kind==='tangent'&&o.matchSecant===true){
   if(!inX(a)||!inX(b)||a>=b)throw Error('Matching tangent requires the actual secant interval');
   const slope=(evaluate(b)-evaluate(a))/(b-a),d=derivative(ast),residual=x=>val(d,x)-slope;
   let left=a,right=b,lo=residual(left),hi=residual(right);
   if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo*hi>0){
    const points=sample(a,b,129,x=>x);let found=false;
    for(let j=1;j<points.length;j++){const u=residual(points[j-1]),v=residual(points[j]);if(Number.isFinite(u)&&Number.isFinite(v)&&u*v<=0){left=points[j-1];right=points[j];lo=u;found=true;break;}}
    if(!found)throw Error('No matching tangent found on this interval');
   }
   for(let i=0;i<60;i++){const mid=(left+right)/2,r=residual(mid);if(!Number.isFinite(r))throw Error('Derivative must be continuous near the matching tangent');if(Math.abs(r)<1e-10){left=right=mid;break}if(lo*r<=0)right=mid;else{left=mid;lo=r}}
   at=(left+right)/2;
   if(!(at>a&&at<b)||Math.abs(residual(at))>1e-6*Math.max(1,Math.abs(slope)))throw Error('Could not verify a matching interior slope');
  }
  if(o.kind==='area'||o.kind==='rectangle'){
   if(!inX(a)||!inX(b)||a>b||(!other&&!inY(0)))throw Error('Graph areas need ordered bounds and visible y=0 baseline');
   if(other&&o.kind==='rectangle')throw Error('Use area for two-function regions; rectangles require a horizontal baseline');
   const height=o.kind==='rectangle'?evaluate(o.endpoint==='right'?b:a):null;
   const samples=sample(a,b,65,x=>({x,y:height??evaluate(x)}));
   if(samples.some(v=>!inY(v.y)))throw Error('Graph area exceeds its plotted y-domain');
   const bottom=sample(a,b,48,x=>({x,y:baseline(x)}));
   if(bottom.some(v=>!inY(v.y)))throw Error('Area baseline exceeds its plotted y-domain');
   const start=p(a,baseline(a));
   const points=[start,...samples.map(v=>p(v.x,v.y)),...bottom.reverse().map(v=>p(v.x,v.y)),start];
   return [path(id,points,o.kind==='area'?sage:gold,.23),label(id+'_bound',{x:X(b),y:Math.min(407,Y(0)+45)},o.bLabel||'b = '+fmt(b))];
  }
  if(o.kind==='secant'){
   if(!inX(a)||!inX(b)||a===b||!inY(evaluate(a))||!inY(evaluate(b)))throw Error('Secant endpoints must lie on the displayed curve');
   const start=p(a,evaluate(a)),end=p(b,evaluate(b));
   return [{...line(id,start,end,gold,4),label:'m = '+fmt((evaluate(b)-evaluate(a))/(b-a))},{...dot(id+'_a',start,gold),label:o.aLabel||'x = '+fmt(a)},{...dot(id+'_b',end,gold),label:o.bLabel||'x = '+fmt(b)}];
  }
  if(!inX(at)||!inY(evaluate(at)))throw Error('Tangent point must lie on the displayed curve');
  const y=evaluate(at),m=val(derivative(ast),at);
  if(!valid(m))throw Error('Tangent derivative must be finite');
  let left=Math.max(xMin,at-(xMax-xMin)*.18),right=Math.min(xMax,at+(xMax-xMin)*.18);
  if(m!==0){const q=[at+(yMin-y)/m,at+(yMax-y)/m].sort((a,b)=>a-b);left=Math.max(left,q[0]);right=Math.min(right,q[1]);}
  if(right-left<1e-8)throw Error('Tangent is outside the graph');
  return [{...line(id,p(left,y+m*(left-at)),p(right,y+m*(right-at)),gold,4),label:'m = '+fmt(m)},{...dot(id+'_point',p(at,y),gold),label:o.atLabel||'x = '+fmt(at)}];
 };
 const frames=Array.from({length:17},(_,i)=>{
  const marks=overlays.flatMap((o,j)=>overlayObjects(o,j,i/16));
  // Area fills must remain behind axes and curves, never obscure the data.
  return [...marks.filter(o=>o.type==='polyline'),...axes,...curves,...names,...marks.filter(o=>o.type!=='polyline')];
 });
 return frames;
}
