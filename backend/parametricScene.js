// A media-independent visual grammar. Gemini selects the entities and laws;
// the app samples bounded numerical expressions, never executes generated JS.
import {parse,val} from '../frontend/shared/mathExpression.js';
import {coordinateGraphFrames} from './coordinateGraph.js';
import {mechanismFrames} from './rigidMechanism.js';
const count=17, points=65;
const finite=(n,limit=1600)=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=limit;
function value(expr,x,t){
 if(typeof expr==='number'){if(finite(expr))return expr;throw Error('Non-finite coordinate')}
 if(typeof expr!=='string'||expr.length>120||!expr.trim())throw Error('Missing numerical expression');
 // x is the curve parameter; t is the normalized playback time, not code.
 const normalized=expr.replace(/\bt\b/g,'('+t.toFixed(8)+')');
 const result=val(parse(normalized,{simplify:false}),x);
 if(!finite(result))throw Error('Non-finite or out-of-range expression: '+expr.slice(0,60));
 return result;
}
function frameObject(o,t){
 const {motion,curve,...base}=o;
 if(motion){
  if(typeof motion!=='object'||Object.keys(motion).some(k=>!['x','y','rotation','dx','dy','radius','width','height'].includes(k)))throw Error('Invalid motion fields');
  base.position={...base.position};
  base.dimensions={...base.dimensions};
  for(const [k,v] of Object.entries(motion)){
   const n=value(v,t,t);
   if(['x','y'].includes(k))base.position[k]=n;
   else if(k==='rotation')base.rotation=n;
   else base.dimensions[k]=n;
  }
 }
 if(curve){
  if(o.type!=='polyline'||!finite(curve.from,100)||!finite(curve.to,100)||curve.to<=curve.from||curve.to-curve.from>180)throw Error('Invalid curve interval');
  base.dimensions={...base.dimensions,points:Array.from({length:points},(_,i)=>{
   const x=curve.from+(curve.to-curve.from)*i/(points-1);
   return {x:value(curve.x,x,t),y:value(curve.y,x,t)};
  })};
  // Never draw a straight bridge across an unresolved pole.
  if(base.dimensions.points.some((p,i,a)=>i&&Math.hypot(p.x-a[i-1].x,p.y-a[i-1].y)>250))throw Error('Curve discontinuity: split the curve into separate continuous segments');
 }
 return base;
}
export function expandParametricStep(step){
 if(step.rig){
  if(step.graph||step.equations||step.objects?.length)throw Error('Choose a computed mechanism or another visual stage, not both');
  const frames=mechanismFrames(step.rig);return {...step,objects:frames[0],computedFrames:frames};
 }
 if(step.equations){
  if(!Array.isArray(step.equations)||step.equations.length<1||step.equations.length>3||step.equations.some(v=>typeof v!=='string'||v.length>100||!/[=∫∑√→≤≥<>±−+^]/.test(v)))throw Error('An equation stage needs one to three concise mathematical expressions');
  if(step.graph||step.objects?.length)throw Error('Choose an equation-only stage or a graph, not both');
  return {...step,objects:step.equations.map((label,i)=>({id:'equation_row_'+i,type:'text',position:{x:400,y:225+(i-(step.equations.length-1)/2)*72},dimensions:{fontSize:22},color:'#284b36',label}))};
 }
 if(step.graph){
  const frames=coordinateGraphFrames(step.graph);
  return {...step,objects:frames[0],computedFrames:frames};
 }
 if(!Array.isArray(step.objects)||step.objects.length>25)throw Error('Use at most 25 visual objects per scene');
 if(!step.objects.some(o=>o.motion||o.curve))return {...step,objects:step.objects};
 const dynamic=step.objects.filter(o=>o.motion||o.curve);
 if(dynamic.length>10)throw Error('Use at most 10 computed objects per scene');
 const frames=Array.from({length:count},(_,i)=>({objects:step.objects.map(o=>frameObject(o,i/(count-1)))}));
 return {...step,objects:frames[0].objects,computedFrames:frames.map(f=>f.objects)};
}
