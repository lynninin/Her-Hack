// Connected, fixed-length mechanisms. Each link begins at its parent's
// endpoint; every attached body follows the same computed coordinate system.
// No generated screen coordinates for individual rods or joints.
import {parse,val} from '../frontend/shared/mathExpression.js';
const number=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const identifier=s=>typeof s==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,30}$/.test(s);
const pt=p=>Array.isArray(p)&&p.length===2&&p.every(n=>number(n,0,800));
const lerp=(a,b,t)=>a+(b-a)*t;
const state=(v,t)=>{
 if(number(v,-720,720))return v;
 if(Array.isArray(v)&&v.length===2&&v.every(n=>number(n,-720,720)))return lerp(v[0],v[1],t);
 if(typeof v==='string'&&v.length<=100){const n=val(parse(v.replace(/\bt\b/g,'('+t.toFixed(8)+')'),{simplify:false}),t);if(number(n,-720,720))return n;}
 throw Error('Mechanism angle must be a finite number, pair of angles, or bounded expression in t');
};
const mixPoint=(a,b,t)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)});
const convert=p=>({x:p[0],y:p[1]});
const shape=(id,type,position,dimensions,label,color='#497957')=>({id,type,position,dimensions,color,...(typeof label==='string'&&label.trim()?{label:label.trim().slice(0,35)}:{})});
export function mechanismFrames(rig){
 if(!rig||!pt(rig.origin)||rig.origin[1]>450||!Array.isArray(rig.links)||!rig.links.length||rig.links.length>5)throw Error('Mechanism needs one origin and 1–5 connected links');
 const links=rig.links,bodies=rig.bodies||[],vectors=rig.vectors||[];
 if(!Array.isArray(bodies)||bodies.length>5||!Array.isArray(vectors)||vectors.length>5)throw Error('Mechanism can contain at most five bodies and five vectors');
 const ids=new Set(['root']);
 for(const l of links){if(!identifier(l.id)||ids.has(l.id)||!number(l.length,15,420)||!ids.has(l.parent||'root'))throw Error('Link needs unique ID, earlier parent, and positive fixed length');ids.add(l.id)}
 for(const b of bodies){if(!identifier(b.id)||ids.has(b.id)||!number(b.radius,4,40)||!['attached','approach','depart','free'].includes(b.mode))throw Error('Invalid mechanism body');ids.add(b.id)}
 for(const v of vectors){if(!identifier(v.id)||ids.has(v.id))throw Error('Invalid mechanism vector');ids.add(v.id)}
 return Array.from({length:17},(_,i)=>{
  const t=i/16,root=convert(rig.origin),positions=new Map([['root',root]]),segments=new Map(),draw=[];
  for(const l of links){
   const start=positions.get(l.parent||'root'),angle=state(l.angle,t)*Math.PI/180;
   const end={x:start.x+l.length*Math.sin(angle),y:start.y+l.length*Math.cos(angle)};
   positions.set(l.id,end);segments.set(l.id,{start,end});
   draw.push(shape('rig_link_'+l.id,'line',start,{dx:end.x-start.x,dy:end.y-start.y,strokeWidth:8},l.label));
  }
  for(const b of bodies){
   let point;
   if(b.mode!=='free'){
    const segment=segments.get(b.link),fraction=b.fraction??1;
    if(!segment||!number(fraction,0,1))throw Error('Body attachment must refer to an existing link and fraction');
    const anchor=mixPoint(segment.start,segment.end,fraction);
    // Contact occurs at the specified point on the link; the center is one
    // radius away along an optional contact normal, or exactly at the point
    // for a point-mass representation attached to the link.
    const offset=b.offset??[0,0];
    if(!Array.isArray(offset)||offset.length!==2||!offset.every(n=>number(n,-70,70)))throw Error('Invalid body contact offset');
    const angle=Math.atan2(segment.end.x-segment.start.x,segment.end.y-segment.start.y);
    const attached={x:anchor.x+offset[0]*Math.cos(angle)+offset[1]*Math.sin(angle),y:anchor.y-offset[0]*Math.sin(angle)+offset[1]*Math.cos(angle)};
    if(b.mode==='attached')point=attached;
    else {
     const remote=b.mode==='approach'?b.from:b.to;
     if(!pt(remote))throw Error('Approach or departure needs a finite starting or ending point');
     point=b.mode==='approach'?mixPoint(convert(remote),attached,t):mixPoint(attached,convert(remote),t);
    }
   }else{
    if(!pt(b.from)||!pt(b.to))throw Error('Free body needs start and end points');
    point=mixPoint(convert(b.from),convert(b.to),t);
   }
   positions.set(b.id,point);
   draw.push(shape('rig_body_'+b.id,'circle',point,{radius:b.radius},b.label,'#aab78c'));
  }
  for(const v of vectors){
   const anchor=positions.get(v.anchor);
   if(!anchor||!number(v.dx,-160,160)||!number(v.dy,-160,160)||Math.hypot(v.dx,v.dy)<4)throw Error('Vector needs a known joint/body and nonzero finite components');
   draw.push(shape('rig_vector_'+v.id,'arrow',anchor,{dx:v.dx,dy:v.dy,strokeWidth:3},v.label,'#345f43'));
  }
  // Draw joints on top of the links; all endpoints and labels are derived.
  for(const [id,p] of positions)if(id==='root'||segments.has(id)&&links.some(l=>l.parent===id))draw.push(shape('rig_joint_'+id,'circle',p,{radius:id==='root'?8:5},id==='root'?(rig.label||'Pivot'):undefined,'#284b36'));
  return draw;
 });
}
