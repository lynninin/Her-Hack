// Schema validation checks structure; this checks that a requested curve is
// actually represented by non-collinear sampled points, not empty axes.
export function requestsCurve(question='',context='') {
  const text=question+' '+context
  return /\b(?:polar rose|rose curve|petal|curve sketch(?:ing)?|inflection point|plot (?:the |a )?(?:function|curve|graph)|graph (?:the|of the) function)\b/i.test(text)
}
function actualCurve(object){
  if(object.type!=='polyline')return false
  const points=object.dimensions?.points||[]
  if(points.length<5)return false
  const a=points[0], b=points.find(p=>Math.hypot(p.x-a.x,p.y-a.y)>1)
  if(!b)return false
  return points.some(p=>Math.abs((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x))/Math.hypot(b.x-a.x,b.y-a.y)>1)
}
export function hasUsableCurve(lesson){
  return Boolean(lesson?.steps?.length && lesson.steps.at(-1).objects.some(actualCurve))
}
export function usesDiagramStage(lesson) {
  return Boolean(lesson?.steps?.some(s=>s.objects.some(o=>o.type==='polyline')))
}

// Every frame must teach something. Axes, decorations and empty frames are
// not a diagram. Formula walkthroughs are allowed without inventing a graph.
function isVector(o){return o.type==='line'||o.type==='arrow'}
function axisLike(o){return isVector(o)&&/(?:axis|axes|grid|guide|tick)/i.test(o.id||'')}
function crosses(a,b){
  const ad=a.dimensions||{},bd=b.dimensions||{};
  if(!a.position||!b.position)return false;
  const horizontal=o=>Math.abs(o.dx)>40&&Math.abs(o.dy)<2;
  const vertical=o=>Math.abs(o.dy)>40&&Math.abs(o.dx)<2;
  if(!horizontal(ad)||!vertical(bd))return false;
  const x=b.position.x,y=a.position.y;
  return x>=Math.min(a.position.x,a.position.x+ad.dx)&&x<=Math.max(a.position.x,a.position.x+ad.dx)&&y>=Math.min(b.position.y,b.position.y+bd.dy)&&y<=Math.max(b.position.y,b.position.y+bd.dy);
}
function drawn(o){
  const d=o.dimensions||{};
  if(o.type==='polyline')return (d.points||[]).some(p=>Math.hypot(p.x-d.points[0].x,p.y-d.points[0].y)>5);
  if(o.type==='circle')return d.radius>=2;
  if(o.type==='rectangle')return d.width>=5&&d.height>=5;
  if(isVector(o))return Math.hypot(d.dx,d.dy)>5;
  return false;
}
const words=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/['’]/g,'').match(/[a-z]{3,}/g)||[];
const ignored=new Set(['the','and','for','with','how','find','finding','understanding','introduction','concept','correctly','lesson','using','rule','learn','explore','visual','basic','about','from']);
function topicWords(s){return words(s).filter(w=>!ignored.has(w)).map(w=>w.replace(/(?:ing|s)$/,''))}
// Rendering order matters: a filled body created later completely covers
// a smaller body underneath it. Intentional nesting remains valid when the
// container is drawn first. Lines/curves can intersect to teach a mechanism.
function coveredBody(objects){
 const bodies=objects.filter(o=>['circle','rectangle'].includes(o.type));
 const radius=o=>o.type==='circle'?o.dimensions.radius:Math.hypot(o.dimensions.width,o.dimensions.height)/2;
 for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
  const a=bodies[i],b=bodies[j];
  if(b.type==='rectangle'&&b.dimensions.width*b.dimensions.height>45000&&!b.label)continue;
  // Ignore rotated rectangular containers: bounding-box containment is not exact.
  if(b.type==='rectangle'&&b.rotation)continue;
  const dx=Math.abs(a.position.x-b.position.x),dy=Math.abs(a.position.y-b.position.y);
  const r=radius(a);
  const hidden=b.type==='circle'?Math.hypot(dx,dy)+r<b.dimensions.radius-2:
    dx+r<b.dimensions.width/2-2&&dy+r<b.dimensions.height/2-2;
  if(hidden)return true;
 }
 return false;
}
// Determine graph requirements from the question, not from distractors or
// the model's own captions. Abstract derivations need equations, not fake shapes.
export function graphRequirements(question='',context=''){
 const original=(String(context||'').split('\n').find(l=>/^Question:/i.test(l))||'');
 const text=question+' '+original;
 if(/\b(?:improper integrals?|area under (?:the |a )?(?:curve|graph)|area bounded by|area between (?:the |two )?(?:curves|graphs))\b/i.test(text))return 'area';
 if(/\bmean value theorem\b/i.test(text))return 'slopes';
 if(/\b(?:tangent (?:line|slope)|secant (?:line|slope)|slope of (?:the |a )?tangent)\b/i.test(text))return 'tangent';
 return null;
}
function graphEvidence(objects){
 const vectors=objects.filter(isVector);
 const axes=vectors.some(a=>vectors.some(b=>a!==b&&crosses(a,b)));
 const curve=objects.some(o=>o.type==='polyline'&&drawn(o)&&!(o.dimensions.fillOpacity>0));
 const area=objects.some(o=>o.type==='polyline'&&o.dimensions.fillOpacity>0&&(o.dimensions.points||[]).length>=4&&Math.hypot(o.dimensions.points[0].x-o.dimensions.points.at(-1).x,o.dimensions.points[0].y-o.dimensions.points.at(-1).y)<.01);
 const tangents=vectors.some(o=>/tangent|secant|slope/i.test(o.id)&&!axisLike(o));
 return {axes,curve,area,tangents};
}
function graphIssue(steps,req){
 if(!req)return null;
 const evidence=steps.map(s=>graphEvidence(s.objects||[]));
 if(!evidence.some(e=>e.axes&&e.curve))return 'Show the actual function on one shared, labeled coordinate system, not disconnected lines or floating curves';
 if(req==='area'&&!evidence.some(e=>e.axes&&e.curve&&e.area))return 'Show the actual shaded integral region and its bounds on the same graph';
 if(req==='tangent'&&!evidence.some(e=>e.axes&&e.curve&&e.tangents))return 'Show a tangent or secant attached to the curve on the same axes';
 if(req==='slopes'&&!evidence.some(e=>e.axes&&e.curve&&(e.tangents||e.area)))return 'Show the compared slopes or bounding regions on one function graph';
 return null;
}
export function lessonQualityIssue(lesson,question='',context=''){
  const steps=lesson?.steps||[];
  if(!steps.length)return 'No teaching steps';
  const title=question.match(/^Explain (.+?) in a short visual lesson/i)?.[1];
  if(title){
    const expected=topicWords(title), actual=topicWords(lesson.title);
    if(expected.length&&actual.length&&!expected.some(w=>actual.some(v=>v===w||v.startsWith(w)||w.startsWith(v))))return 'Lesson title does not match the selected concept';
  }
  for(const s of steps){
    const objects=s.objects||[],vectors=objects.filter(isVector);
    const axes=new Set(vectors.filter(axisLike));
    for(const a of vectors)for(const b of vectors)if(a!==b&&crosses(a,b)){axes.add(a);axes.add(b)}
    if(coveredBody(objects))return 'A foreground filled shape hides a different body; draw enclosing shapes before their contents';
    if(objects.some(o=>o.type==='rectangle'&&o.dimensions?.width>=650&&o.dimensions?.height>=300))return 'Oversized rectangle obscures the lesson';
    const content=objects.filter(o=>drawn(o)&&!axes.has(o));
    // A point marker alone doesn't explain an empty graph.
    if(axes.size>=2&&!content.some(o=>o.type!=='circle'||o.dimensions.radius>=12))return 'Empty coordinate system';
    const formula=String(s.formula||'').trim();
    const text=objects.filter(o=>o.type==='text'&&o.label?.trim());
    const meaningfulFormula=/[=∫∑√→≤≥≠<>]/.test(formula)||text.some(o=>/[=∫∑√→≤≥≠<>]/.test(o.label));
    if(!content.length&&!meaningfulFormula&&text.length<2)return 'Frame has no explanatory content';
  }
  const requirement=graphRequirements(question,context);
  const missing=graphIssue(steps,requirement);
  if(missing)return missing;
  // A mathematical expression inside a large solid rectangle is an
  // answer card, not a diagram. Require a real derivation instead.
  if(/\b(?:calculus|integrals?|derivatives?|algebra|equations?|theorems?|limits?|trigonometr\w*|mathematics|integration by parts|algebraic manipulation|solve (?:the |an )?equation)\b/i.test(question+' '+(context||'').split('\n').find(l=>/^Question:/i.test(l)))){
    if(steps.some(s=>s.objects.some(o=>o.type==='rectangle'&&o.dimensions.width>=350&&/[=∫^]|\+ C\b/.test(o.label||''))))return 'Replace formula cards with concise worked equations; show how the answer follows';
    if(steps.some(s=>s.objects.some(o=>['circle','rectangle'].includes(o.type)&&/^(?:minus|plus|multiply|divide|equals)$/i.test(o.label||''))))return 'Use mathematical operators in the actual equation, not disconnected operator bubbles';
  }
  const nonlinear=/\b(?:polar rose|rose curve|petal|inflection point)\b/i.test(question+' '+context);
  const graph= o=>actualCurve(o)||(o.type==='polyline'&&drawn(o))||(isVector(o)&&!axisLike(o)&&Math.abs(o.dimensions?.dx)>5&&Math.abs(o.dimensions?.dy)>5);
  if(requestsCurve(question,context)&&!steps.some(s=>s.objects.some(nonlinear?actualCurve:graph)))return 'A required curve is missing from the lesson';
  if(steps.length>1&&steps.every(s=>JSON.stringify([s.objects,s.formula,s.computedFrames])===JSON.stringify([steps[0].objects,steps[0].formula,steps[0].computedFrames])))return 'No visual progression';
  return null;
}
