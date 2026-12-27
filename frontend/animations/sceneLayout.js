// Fit a complete lesson once (not separately for each animation frame), so
// steps keep the same coordinate system and objects cannot drift off canvas.
export function fitLessonToCanvas(spec) {
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  const include=(x,y)=>{left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)};
  for(const step of spec.steps)for(const o of [step.objects,...(step.computedFrames||[])].flat()){
    const d=o.dimensions, {x,y}=o.position, r=(o.rotation||0)*Math.PI/180;
    const transformed=(u,v)=>include(x+u*Math.cos(r)-v*Math.sin(r),y+u*Math.sin(r)+v*Math.cos(r));
    if(o.type==='rectangle')for(const u of [-d.width/2,d.width/2])for(const v of [-d.height/2,d.height/2])transformed(u,v);
    else if(o.type==='circle'){include(x-d.radius,y-d.radius);include(x+d.radius,y+d.radius)}
    else if(o.type==='polyline')for(const p of d.points)transformed(p.x,p.y);
    else if(o.type==='arrow'||o.type==='line'){transformed(0,0);transformed(d.dx,d.dy)}
    else if(o.type==='text'){transformed(0,-Math.min(d.fontSize,28)/2);transformed(0,Math.min(d.fontSize,28)/2)}
  }
  if(!Number.isFinite(left))return spec;
  // Preserve existing in-frame animations exactly; shrink/center only overflow.
  if(left>=12&&right<=788&&top>=12&&bottom<=438)return spec;
  const scale=Math.min(1,752/Math.max(1,right-left),402/Math.max(1,bottom-top));
  const cx=(left+right)/2,cy=(top+bottom)/2;
  const fit=o=>{
    const d={...o.dimensions};
    for(const k of ['width','height','radius','dx','dy','strokeWidth','fontSize'])if(Number.isFinite(d[k]))d[k]*=scale;
    if(d.points)d.points=d.points.map(p=>({x:p.x*scale,y:p.y*scale}));
    return {...o,position:{x:400+(o.position.x-cx)*scale,y:225+(o.position.y-cy)*scale},dimensions:d};
  };
  return {...spec,steps:spec.steps.map(step=>({...step,objects:step.objects.map(fit),...(step.computedFrames?{computedFrames:step.computedFrames.map(frame=>frame.map(fit))}:{})}))};
}
