import {forestColor} from '../frontend/animations/forestPalette.js';
import {validateVisual} from '../frontend/animations/visualRenderer.js';
import {lessonQualityIssue} from '../frontend/animations/lessonQuality.js';

const txt=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const num=v=>typeof v==='number'&&Number.isFinite(v)?v:typeof v==='string'&&v.trim()&&Number.isFinite(Number(v))?Number(v):undefined;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const point=p=>Array.isArray(p)?{x:num(p[0]),y:num(p[1])}:{x:num(p?.x),y:num(p?.y)};
const okPoint=p=>Number.isFinite(p.x)&&Number.isFinite(p.y);
const dimensions={circle:['radius'],rectangle:['width','height'],line:['dx','dy','strokeWidth'],arrow:['dx','dy','strokeWidth'],text:['fontSize'],polyline:['strokeWidth']};

// Only repair representation, never invent a missing coordinate, curve or force.
export function normalizeDirectLesson(raw,input){
 if(!raw||!Array.isArray(raw.steps))throw Error('Expected steps array');
 const types=new Map(),steps=[];
 for(const s of raw.steps.slice(0,6)){
  const description=txt(s?.description||s?.caption||s?.explanation,500);
  if(!description||!Array.isArray(s?.objects))continue;
  const formula=txt(s.formula,160),objects=[],ids=new Set();
  for(const [i,o] of s.objects.slice(0,60).entries()){
   if(!o||typeof o!=='object')continue;
   const type=o.type==='rect'?'rectangle':o.type;
   if(!Object.hasOwn(dimensions,type))continue;
   const position=point(o.position||o);
   if(!okPoint(position))continue;
   const d=o.dimensions||o, result={};
   for(const key of dimensions[type]){
    const v=num(d[key]??(key==='radius'?d.r:undefined));
    result[key]=v??(key==='strokeWidth'?3:key==='fontSize'?20:undefined);
   }
   if(type==='polyline'){
    if(!Array.isArray(d.points))continue;
    result.points=d.points.slice(0,128).map(point);
    if(result.points.length<2||!result.points.every(okPoint))continue;
    result.strokeWidth=clamp(result.strokeWidth,1,30);
    if(num(d.fillOpacity)!==undefined)result.fillOpacity=clamp(num(d.fillOpacity),0,1);
   }
   let id=txt(o.id,54).replace(/[^a-zA-Z0-9_-]/g,'_')||type+'_'+i;
   if(!/^[a-zA-Z]/.test(id))id='o_'+id;
   if(types.has(id)&&types.get(id)!==type)id=id+'_'+type;
   if(ids.has(id))id=id+'_'+i;
   if(ids.has(id)||(types.has(id)&&types.get(id)!==type))continue;
   const label=txt(o.label||o.text,160);
   const obj={id,type,position,dimensions:result,color:forestColor(o.color),...(label?{label}:{}),...(num(o.rotation)!==undefined?{rotation:clamp(num(o.rotation),-360,360)}:{}),...(typeof o.highlight==='boolean'?{highlight:o.highlight}:{})};
   try{validateVisual({conceptId:'check',title:'check',description:'check',renderer:'svg',steps:[{description,duration:4000,objects:[obj]}]});}catch{continue;}
   ids.add(id);types.set(id,type);objects.push(obj);
  }
  const duration=clamp(num(s.duration)??4000,300,30000);
  const frame={description,duration,objects,...(formula?{formula}:{})};
  if(!lessonQualityIssue({steps:[frame]}))steps.push(frame);
 }
 const title=txt(input.question.match(/^Explain (.+?) in a short visual lesson/i)?.[1]||raw.title||input.question,100);
 return {conceptId:input.conceptId||txt(raw.conceptId,80)||'generated',title,description:txt(raw.description,500)||steps[0]?.description||title,renderer:'svg',steps};
}
