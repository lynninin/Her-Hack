// Deterministic collision avoidance in the 800 × 450 SVG coordinate system.
const clamp = (n,min,max) => Math.min(max,Math.max(min,n))
export const labelGap = 8

export function isExplanationLabel(text) {
  return /^(?:mistake|common mistake|correction|explanation|remember|tip|warning|note|key takeaway)\s*:/i.test(text.trim()) ||
    (text.length >= 60 && (text.match(/\b[a-zA-Z]{2,}\b/g)||[]).length >= 10)
}

export function worldAnchor(x,y,localX=0,localY=0,rotation=0) {
  const r=rotation*Math.PI/180, c=Math.cos(r),s=Math.sin(r)
  return {x:x+localX*c-localY*s,y:y+localX*s+localY*c}
}
export function labelsIntersect(a,b,gap=labelGap) {
  return Math.abs(a.x-b.x) < (a.width+b.width)/2+gap-0.001 &&
    Math.abs(a.y-b.y) < (a.height+b.height)/2+gap-0.001
}

// Geometry-aware obstacles. For curves and arrows, reserve the actual stroked
// segments rather than the whole bounding box (which would block graph labels).
function bounds(o) {
  if(o.kind==='circle')return {x:o.x,y:o.y,width:2*o.radius,height:2*o.radius};
  if(o.kind==='rect')return o;
  const xs=o.points.map(p=>p.x),ys=o.points.map(p=>p.y),r=o.stroke/2;
  const l=Math.min(...xs)-r,rgt=Math.max(...xs)+r,t=Math.min(...ys)-r,b=Math.max(...ys)+r;
  return {x:(l+rgt)/2,y:(t+b)/2,width:rgt-l,height:b-t};
}
function segmentHitsBox(a,b,l,r,t,bot) {
  // Clip the segment to the expanded label rectangle (slab intersection).
  let start=0,end=1;
  for(const [v,d,lo,hi] of [[a.x,b.x-a.x,l,r],[a.y,b.y-a.y,t,bot]]){
    if(Math.abs(d)<1e-9){if(v<lo||v>hi)return false;continue}
    const u=(lo-v)/d,w=(hi-v)/d;
    start=Math.max(start,Math.min(u,w));end=Math.min(end,Math.max(u,w));
    if(start>end)return false;
  }
  return true;
}
export function geometryIntersects(label,o,gap=4) {
  if(!labelsIntersect(label,o.bounds||bounds(o),gap))return false;
  if(o.kind==='rect')return true;
  if(o.kind==='circle'){
    const dx=Math.max(0,Math.abs(o.x-label.x)-label.width/2),dy=Math.max(0,Math.abs(o.y-label.y)-label.height/2);
    return Math.hypot(dx,dy)<o.radius+gap;
  }
  const q=gap+o.stroke/2,l=label.x-label.width/2-q,r=label.x+label.width/2+q,t=label.y-label.height/2-q,b=label.y+label.height/2+q;
  return o.points.slice(1).some((p,i)=>segmentHitsBox(o.points[i],p,l,r,t,b));
}
export function layoutLabels(labels,{width=800,height=450,padding=10,gap=labelGap,maxVisible=24,obstacles=[]}={}) {
  const placed=[], overflow=[];
  const geometry=obstacles.map(o=>({...o,bounds:bounds(o)}));
  const sorted=[...labels].sort((a,b)=>(b.priority??0)-(a.priority??0)||String(a.id).localeCompare(String(b.id)));
  for(const item of sorted) {
    if(item.caption || placed.length>=maxVisible || item.width>width-2*padding || item.height>height-2*padding) {
      overflow.push(item);continue;
    }
    const minX=padding+item.width/2,maxX=width-padding-item.width/2;
    const minY=padding+item.height/2,maxY=height-padding-item.height/2;
    const x=clamp(item.x,minX,maxX),y=clamp(item.y,minY,maxY);
    const make=(px,py)=>({...item,x:clamp(px,minX,maxX),y:clamp(py,minY,maxY),anchorX:item.x,anchorY:item.y});
    const clear=candidate=>{
      const anchored=item.fitsShape&&Math.hypot(candidate.x-item.x,candidate.y-item.y)<.5;
      // Text that fits is deliberately printed inside its own shape. Everything
      // else must be clear of every shape, including its own anchor object.
      return !placed.some(other=>labelsIntersect(candidate,other,gap))&&
        !geometry.some(o=>!(anchored&&o.id===item.id)&&geometryIntersects(candidate,o,4));
    };
    let best=make(x,y);
    if(!clear(best)) {
      const xs=new Set([x,minX,maxX]),ys=new Set([y,minY,maxY]);
      for(const p of [...placed,...geometry.map(o=>o.bounds)]) {
        const dx=(p.width+item.width)/2+gap,dy=(p.height+item.height)/2+gap;
        xs.add(clamp(p.x-dx,minX,maxX));xs.add(clamp(p.x+dx,minX,maxX));
        ys.add(clamp(p.y-dy,minY,maxY));ys.add(clamp(p.y+dy,minY,maxY));
      }
      // Local grid candidates let an annotation sit between diagonal lines or
      // on either side of a curve without moving all the way to the plot edge.
      const candidates=[];
      for(let dx=-80;dx<=80;dx+=16)for(let dy=-80;dy<=80;dy+=16)candidates.push({px:clamp(x+dx,minX,maxX),py:clamp(y+dy,minY,maxY)});
      for(const px of xs)for(const py of ys)candidates.push({px,py});
      candidates.forEach(c=>{c.dist=(c.px-item.x)**2+(c.py-item.y)**2});
      candidates.sort((a,b)=>a.dist-b.dist || a.py-b.py || a.px-b.px);
      best=undefined;
      for(const {px,py} of candidates) {
        const c=make(px,py);
        if(clear(c)){best=c;break}
      }
      // A dense scene may have no nearby free location. Keep the actual
      // drawing intact; the existing caption panel preserves overflow text.
    }
    if(best)placed.push(best);else overflow.push(item);
  }
  return {placed,overflow};
}

// A leader is only useful when its route is unobstructed. Start at the
// edge of its own shape, never through the centre of a mass or node.
export function leaderSegment(p,obstacles=[],labels=[]){
 const {anchorX,anchorY,x,y,width,height}=p;
 const end={x:clamp(anchorX,x-width/2,x+width/2),y:clamp(anchorY,y-height/2,y+height/2)};
 let start={x:anchorX,y:anchorY};
 const dx=end.x-start.x,dy=end.y-start.y,len=Math.hypot(dx,dy);
 if(len<7)return null;
 const owner=obstacles.find(o=>o.id===p.id&&(o.kind==='circle'||o.kind==='rect'));
 if(owner){
  const edge=owner.kind==='circle'?owner.radius:Math.min(Math.abs(dx)>1e-8?owner.width/2*len/Math.abs(dx):Infinity,Math.abs(dy)>1e-8?owner.height/2*len/Math.abs(dy):Infinity);
  if(edge+7>=len)return null;
  start={x:start.x+dx/len*(edge+2),y:start.y+dy/len*(edge+2)};
 }
 // At 2 px intervals test the actual stroked geometry and other labels.
 const distance=Math.hypot(end.x-start.x,end.y-start.y);
 for(let i=0;i<=Math.ceil(distance/2);i++){
  const t=i/Math.ceil(distance/2),probe={x:start.x+(end.x-start.x)*t,y:start.y+(end.y-start.y)*t,width:2,height:2};
  if(obstacles.some(o=>o.id!==p.id&&geometryIntersects(probe,o,1)))return null;
  if(labels.some(l=>l.id!==p.id&&labelsIntersect(probe,l,1)))return null;
 }
 return {start,end};
}
