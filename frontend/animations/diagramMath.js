import {parse,val} from '../shared/mathExpression.js';
const finite=(n,limit=100)=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=limit;
export function vectorResult(matrix,vector){
  if(!Array.isArray(matrix)||matrix.length!==4||!matrix.every(n=>finite(n,30))||!Array.isArray(vector)||vector.length!==2||!vector.every(n=>finite(n,30)))return null;
  const [a,b,c,d]=matrix,[x,y]=vector;
  return [a*x+b*y,c*x+d*y];
}
export function motionState(data,fraction){
  const {left,right,mass,velocity,duration}=data;
  const t=duration*Math.max(0,Math.min(1,fraction)),a=(right-left)/mass;
  return {t,a,x:velocity*t+a*t*t/2,v:velocity+a*t};
}
export function sampleFunction(expression,xMin,xMax){
  if(typeof expression!=='string'||expression.length>100||!finite(xMin)||!finite(xMax)||xMax-xMin<.01||xMax-xMin>80)return null;
  try{
    const ast=parse(expression,{simplify:false});
    const values=Array.from({length:241},(_,i)=>{const x=xMin+(xMax-xMin)*i/240;return {x,y:val(ast,x)}});
    const ys=values.map(p=>p.y).filter(y=>Number.isFinite(y)&&Math.abs(y)<1e7).sort((a,b)=>a-b);
    if(ys.length<8)return null;
    // Robust domain for poles; omit out-of-window values and never connect
    // across a discontinuity. Constant functions receive a nonzero scale.
    let low=ys[Math.floor((ys.length-1)*.03)],high=ys[Math.ceil((ys.length-1)*.97)];
    const robust=Math.max(high-low,Math.abs(high)*.03,.1);
    if(ys[0]>=low-robust*3&&ys.at(-1)<=high+robust*3){low=ys[0];high=ys.at(-1)}
    const pad=Math.max((high-low)*.12,Math.abs(high)*.03,.1);
    low-=pad;high+=pad;
    if(!Number.isFinite(low)||!Number.isFinite(high)||high<=low)return null;
    const segments=[];let seg=[];
    const flush=()=>{if(seg.length>1)segments.push(seg);seg=[]};
    for(const p of values){
      if(!Number.isFinite(p.y)||p.y<low||p.y>high){flush();continue}
      if(seg.length){const last=seg.at(-1),mid=val(ast,(last.x+p.x)/2);if(!Number.isFinite(mid)||mid<low||mid>high||Math.abs(p.y-last.y)>(high-low)*.75)flush()}
      seg.push(p);
    }
    flush();
    return segments.length?{segments,xMin,xMax,yMin:low,yMax:high}:null;
  }catch{return null}
}

// Uniform solid shapes, ideal rolling without slipping from rest.
export const rollingK={disk:.5,hoop:1,sphere:.4};
export function rollingState(data,shape,fraction){
 const k=rollingK[shape],a=9.81*Math.sin(data.angle*Math.PI/180)/(1+k);
 const slow=Math.max(...[data.first,data.second].map(s=>Math.sqrt(2*data.length*(1+rollingK[s])/(9.81*Math.sin(data.angle*Math.PI/180)))));
 const t=Math.min(Math.max(0,fraction)*slow,Math.sqrt(2*data.length/a));
 const x=Math.min(data.length,.5*a*t*t);
 return {t,x,a,v:a*t,rotation:x/data.radius,finish:Math.sqrt(2*data.length/a),translation:1/(1+k),rotationEnergy:k/(1+k)};
}
