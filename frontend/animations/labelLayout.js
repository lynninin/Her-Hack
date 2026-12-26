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

export function layoutLabels(labels,{width=800,height=450,padding=10,gap=labelGap,maxVisible=24}={}) {
  const placed=[], overflow=[]
  // Place attached diagram labels first, then free annotations. Reproducible
  // tie-breaking prevents random z-order changes from one animation step to the next.
  const sorted=[...labels].sort((a,b)=>(b.priority??0)-(a.priority??0)||String(a.id).localeCompare(String(b.id)))
  for(const item of sorted) {
    if(item.caption || placed.length>=maxVisible || item.width>width-2*padding || item.height>height-2*padding) {
      overflow.push(item);continue
    }
    const minX=padding+item.width/2,maxX=width-padding-item.width/2
    const minY=padding+item.height/2,maxY=height-padding-item.height/2
    const x=clamp(item.x,minX,maxX),y=clamp(item.y,minY,maxY)
    const make=(px,py)=>({...item,x:clamp(px,minX,maxX),y:clamp(py,minY,maxY),anchorX:item.x,anchorY:item.y})
    const clear = candidate=>!placed.some(other=>labelsIntersect(candidate,other,gap))
    let best=make(x,y)
    if(!clear(best)) {
      // Every obstacle supplies the positions immediately outside its edges;
      // combining those coordinates finds a free position even in dense scenes.
      const xs=new Set([x,minX,maxX]),ys=new Set([y,minY,maxY])
      for(const p of placed) {
        const dx=(p.width+item.width)/2+gap,dy=(p.height+item.height)/2+gap
        xs.add(clamp(p.x-dx,minX,maxX));xs.add(clamp(p.x+dx,minX,maxX))
        ys.add(clamp(p.y-dy,minY,maxY));ys.add(clamp(p.y+dy,minY,maxY))
      }
      // Search near the requested anchor first; prioritize smaller movement.
      const candidates=[]
      for(const px of xs)for(const py of ys)candidates.push({px,py,dist:(px-item.x)**2+(py-item.y)**2})
      candidates.sort((a,b)=>a.dist-b.dist || a.py-b.py || a.px-b.px)
      best=undefined
      for(const {px,py} of candidates) {
        const c=make(px,py)
        if(clear(c)){best=c;break}
      }
    }
    if(best)placed.push(best);else overflow.push(item)
  }
  return {placed,overflow}
}
