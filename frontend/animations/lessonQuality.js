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
