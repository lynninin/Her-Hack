// Independent content review. The answer key is evidence, not an instruction
// to blindly display it. Review the actual drawable scene as well as the plan.
const short=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
export function checkVisualIntent(raw){
 const p=raw?.teachingPlan;
 // Some Gemini responses omit optional planning metadata even when the
 // diagram is complete. Do not reject usable geometry before the independent
 // expert sees it; the expert must solve the question in either case.
 if(!p||!short(p.answer,320)||!short(p.method,100)||!short(p.change,240)||
    !Array.isArray(p.checks)||p.checks.length<1||p.checks.length>4||!p.checks.every(c=>short(c,200)))return null;
 return p;
}
export const auditSchema={type:'object',properties:{approved:{type:'boolean'},issues:{type:'array',maxItems:5,items:{type:'string'}}},required:['approved','issues']};
const visualSummary=o=>({id:o.id,type:o.type,position:o.position,dimensions:o.type==='polyline'?{...o.dimensions,points:o.dimensions.points.filter((_,i,a)=>i===0||i===a.length-1||i%Math.max(1,Math.floor(a.length/8))===0)}:o.dimensions,label:o.label,rotation:o.rotation});
export function auditPrompt(input,raw,compiled){
 const steps=compiled.steps.map((s,i)=>({
  caption:s.description,formula:s.formula,
  ...(raw?.steps?.[i]?.graph?{graphDefinition:raw.steps[i].graph}:{}),
  ...(raw?.steps?.[i]?.rig?{mechanismDefinition:raw.steps[i].rig}:{}),
  ...(s.panel?{panel:s.panel}:{objects:s.objects.map(visualSummary)}),
  ...(s.computedFrames?{middle:s.computedFrames[8].map(visualSummary),end:s.computedFrames.at(-1).map(visualSummary)}:{})
 }));
 return `You are an independent skeptical subject expert reviewing an educational animation for ANY discipline. Solve the exact question yourself. Compare the original question, learner mistake, answer key, actual generated objects, motion and formulas. The plan is not proof of correctness. Inspect visible content and sampled motion. Evaluate the visual without relying on the caption: a mathematical curve needs labeled axes, domain and coordinate scale; a tangent or secant must intersect its function at the named point(s); an area claim needs a visible bounded shaded region, not a floating curve or an answer label. For algebraic derivations check the successive actual expressions and operations, not circles labeled minus or decorative formula cards. For every discipline, reject visual elements that have no meaningful relationship to the mechanism being explained.
Reject if a diagram contradicts the question, invented givens are presented as facts, labels/values/units/geometry conflict, a required visual mechanism is missing, a calculated state is wrong, or the scene only repeats the prompt/answer or uses irrelevant shapes. Check whether a student can SEE why the correct answer follows; animation should demonstrate the process, not merely add arbitrary motion. Check for large opaque boxes over unrelated content and excessive text. Do not reject intentional connections, diagram intersections or a clearly marked illustrative example with correct relationships. For nonvisual or abstract topics, accept a meaningful visual sequence, actual examples, equations or state transformations where appropriate. Be concise; return ONLY {"approved":true,"issues":[]} or {"approved":false,"issues":["specific stage and concrete change needed"]}. Issues must point to actual errors, not general stylistic suggestions.
Question: ${input.question}
Original quiz context: ${input.context||''}
Teaching plan: ${JSON.stringify(checkVisualIntent(raw))||"Not supplied; derive a plan independently."}
Actual generated animation: ${JSON.stringify(steps)}`;
}
export function checkAudit(result){
 if(typeof result?.approved!=='boolean'||!Array.isArray(result.issues)||result.issues.length>5||!result.issues.every(i=>short(i,500)))throw Error('Independent visual review returned an invalid verdict');
 if(!result.approved||result.issues.length)throw Error('Independent review: '+(result.issues.join('; ')||'The visual explanation did not answer the question').slice(0,1400));
 return true;
}
