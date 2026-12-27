import {validateVisual} from '../frontend/animations/visualRenderer.js';
import {expandParametricStep} from './parametricScene.js';
// Gemini chooses the teaching representation for every subject. The engine
// owns colours, layout and calculation; no generated code is executed.
import {diagramKinds} from '../frontend/animations/templateContract.js';
import {matchesTopic,normalizeTeachingPlan,checkDiagramGrounding,compileTemplate,curatedTemplate} from './templateAnimations.js';
import {normalizeDirectLesson} from './directAnimation.js';
import {lessonQualityIssue,graphRequirements} from '../frontend/animations/lessonQuality.js';
import {applyForestPalette,forestPalette} from '../frontend/animations/forestPalette.js';
const numerical=new Set(['energy','motion','rolling','projectile','pendulum','wave','spring','collision','scatter','plot','vector']);
export function numericalKinds(lesson){
 return [...new Set(lesson?.steps?.map(s=>s.panel?.kind).filter(k=>numerical.has(k))||[])];
}
export function plannerPrompt(input,required=[]){
 return `You are a visual tutor for ANY subject. First understand the exact quiz question, correct answer, and the student's misconception. Decide what the learner actually needs to see change and why. Do not simply show the question and answer. Work out the answer from the question, identify what changes, and use the correct quantity, relation or mechanism to drive every frame. Choose one form and return JSON only. Before the steps, include a "teachingPlan":{"answer":"your independently solved answer (not a copy of the option)","method":"specific visual representation","change":"what the learner observes changing and why","checks":["one to four concrete facts/equations the visualization must satisfy"]}. This is internal planning data, never displayed to the learner. The scene must implement this plan: do not choose a method just because an existing model is available if it cannot express this question. Each heading: at most 6 words; each description: one short sentence, at most 16 words. On-screen text: only quantities, symbols, arrows or labels of 1–4 words. Never repeat the question or answer options, never draw explanatory paragraphs, and never use generic concept boxes. Every frame must have a real diagram or motion, not just an isolated label. Use actual science notation (θ₁, m₂, vₓ, ∫, π, Δ).
FORM A: a computed simulation when an available model captures the concept: {"teachingPlan":{"answer":"solved answer","method":"computed model","change":"observable relationship","checks":["actual invariant"]},"presentation":"simulation","description":"short overview","steps":[{"description":"question-specific reasoning","formula":"optional","panel":{"kind":"MODEL","heading":"short step title","items":[{"label":"concrete quantity","value":"value or relationship"}],"data":{}}}]}
Available models and data:
energy {mass,height,speed,angle,phase} (non-rotating ideal slide/drop, phase start/descend/finish; same parameters across phases; program computes U, K, speed);
motion {left,right,mass,velocity,duration} (horizontal frictionless block, SI);
rolling {first,second,angle,length,radius,phase} (disk/hoop/sphere; phase start/race/finish);
scatter {phase} (equal mass glancing elastic collision with stationary target and nonzero outgoing speeds; phases before/after/angle);
collision {phase,ramp} (equal masses, head-on elastic collision with stationary target; phases approach/impact/depart);
spring {phase} (compare A versus 2A, fixed spring and mass; phases compare/motion/energy);
projectile {speed,angle,height,phase,symbolic} (ideal projectile);
pendulum {length,amplitude} (small-angle, 1–15 degrees);
wave {amplitude,wavelength,frequency} (traveling sinusoid);
plot {expression,xMin,xMax} (actual Cartesian function, syntax +,-,*,/,^,sin/cos/tan/ln/exp/sqrt);
vector {matrix:[a,b,c,d],vector:[x,y]} (2D transformation);
bars {unit,values:[{label,amount}]} (actual quantity comparison, not a replacement for movement);
flow {nodes:[{label,detail}],links:[{from,to,label}],focus} (actual linked data structure or causal mechanism, never quiz-navigation or generic cards).
Use 3–5 stages, units SI. Use source values when explicitly available. If using illustrative assumptions, label them as examples, not question facts. For waves show oscillation/propagation or interference, not a text summary; for projectile motion draw the path and velocity/gravity; for collisions show before/after objects and velocity vectors; for energy show transfer with a physical system and consistent energy bars. A chart cannot replace physical motion. If a graph needs an evolving tangent, multiple functions, a shaded region or a moving intersection, use FORM B with computed curves and motion; a single plot cannot explain these relationships. The engine calculates all geometry from input; never supply screen positions for these models.
FORM B: a custom visual storyboard for all other topics, including biology, chemistry, computer science, engineering, history, geography, language and abstract maths: {"teachingPlan":{"answer":"solved answer","method":"specific visual","change":"observable change","checks":["actual invariant"]},"presentation":"storyboard","title":"topic","description":"short overview","steps":[{"description":"specific reasoning","formula":"optional","duration":4000,"objects":[{"id":"stable_id","type":"circle","position":{"x":180,"y":190},"dimensions":{"radius":18},"color":"#497957","label":"short optional symbol"}]}]}.
Draw the actual content: e.g. molecular structures or particle movement, code memory and links, historical routes or timelines, biological mechanisms, circuit connections, number lines or concrete mathematical transformations. Choose the representation only after understanding the question. Use moving elements, transformations, highlighting or revealing causal relationships; do not return unrelated axes, generic workflow cards, quiz answer diagrams, or bar charts unless comparing quantities is the actual learning objective.
For symbolic derivations (integration by parts, algebra, equation solving, proofs), do not illustrate an operator with a floating circle or a formula in a decorative rectangle. Use a step with "equations":["∫ u dv = uv − ∫ v du","u = x","dv = e^(2x) dx"] and a short description. Each step shows the actual transformation and where the terms originate, not just a highlighted final answer. The renderer places the equations neatly without artificial objects.
For questions about slopes, the mean value theorem, or integral areas, the step-level graph is REQUIRED for every graph scene; use equations for non-graph stages. Never approximate a mathematical curve or tangent using arbitrary SVG coordinates. For Cartesian function graphs, use a step-level graph instead of objects: {"graph":{"expression":"x^2","xMin":-2,"xMax":2,"yMin":0,"yMax":5,"overlays":[{"kind":"tangent","at":[-2,2]}]}}. The engine calculates axes, ticks, curve and exact tangent slopes. The array [-2,2] animates the x-coordinate over the stage. Other overlays: {"kind":"secant","a":1,"b":2}, {"kind":"area","a":1,"b":[1.01,4]}, {"kind":"rectangle","a":1,"b":4,"endpoint":"left"} (or right). Area fills are between the actual curve and y=0; optionally set graph.referenceExpression to a second function to shade the region between the two curves on the same axes. Bounds must lie within the domain. For inequalities from decreasing functions show lower/upper rectangles on the same graph, or a secant between two points and tangent slopes on the SAME curve. If a and b are symbolic, explicitly describe chosen numeric endpoints as an illustrative example and retain the general symbolic inequality in the final equation stage. Use the same axis domain throughout. For improper integrals show axes, the actual integrand, a shaded area growing to a finite displayed bound, and the mathematical limit separately. Never draw disconnected slopes or a floating curve as proof. Provide enough numeric domain to include all overlays. A graph stage does not need an objects array.
For actual continuous motion or a curve, an object may also have a declarative motion map: {"x":"100+400*t","y":"260-200*t*(1-t)","rotation":"360*t"} (absolute screen position, t is 0..1 for the whole stage; ONLY set fields that change). Can also animate dx,dy,radius,width,height where applicable. For a polyline use curve: {"from":0,"to":6.283185,"x":"70*x","y":"-45*sin(x-6.283185*t)"} (coordinates relative to object position, x is curve parameter, t is stage time). Allowed arithmetic: + - * / ^, sin cos tan sqrt exp ln, pi, e. The program calculates 17 frames and 65 curve samples. Prefer these exact functions for dynamics: wave interference, orbit, moving vectors, calculus graphs, changing lengths; no generated code. Use ordinary shapes for structure, moving arrows and paths for mechanisms. Use the correct shape, labels and quantities for the exact question. 
Storyboard allowed SVG object types/dimensions: circle {radius}, rectangle {width,height}, line/arrow {dx,dy,strokeWidth}, polyline {points:[{x,y}],strokeWidth,optional fillOpacity}, text {fontSize} with label. Positions are centers for circles/rectangles/text; relative points for lines/arrows/polylines. Stable IDs across frames. Canvas 800x450; reserve the outside margins and keep labels separate from lines and each other; use stable label anchors, no large background rectangles, no duplicate labels; put explanation below the diagram. Use 3–5 distinct frames, up to 25 objects each. Only forest palette ${forestPalette.join(', ')}. Never execute HTML, JS or code. For code education display actual code as labels/explanations, not executable markup.
${required.length?'A numerical model is available for this question: consider '+required.join(' or ')+' when it expresses the exact question. Otherwise choose the more appropriate custom visual with calculated motion or curves.':''}
Question: ${input.question}
Original quiz context: ${input.context}`;
}
function genericLabels(raw){
 const labels=raw?.steps?.flatMap(s=>(s.objects||[]).map(o=>o.label||''))||[];
 return labels.some(v=>/^(?:question|your answer|your choice|correct answer|answer key|check answer|identify the question)$/i.test(v.trim()));
}
function checkEnergySequence(steps){
 const energy=steps.filter(s=>s.panel.kind==='energy').map(s=>s.panel.data);
 if(!energy.length)return;
 const fixed=d=>JSON.stringify([d.mass,d.height,d.speed,d.angle]);
 if(energy.some(d=>fixed(d)!==fixed(energy[0]))||!energy.some(d=>d.phase==='descend'))throw Error('Energy simulation must keep the same parameters and show a descent');
}
export function compileHybridPlan(raw,input,{required=[],reference}={}){
 if(!raw||!matchesTopic(input,raw))throw Error('Plan does not match the quiz question');
 if(raw.presentation==='simulation'||raw.steps?.some(s=>s.panel)){
  if(graphRequirements(input.question,input.context))throw Error('Use a coordinate graph storyboard with the actual mathematical relationships; a single plot does not demonstrate the required slopes or areas');
  const normalized=normalizeTeachingPlan(raw);
  if(!normalized)throw Error('Provide three different complete teaching stages');
  // A derived curve (derivative, integral, transform, etc.) may legitimately
  // differ from the given function. The independent review checks its meaning.
  const checked=checkDiagramGrounding(input,normalized,{reviewDerivedCurves:true});
  const valid=checked.steps.filter(s=>diagramKinds.includes(s.panel.kind));
  if(valid.length<2)throw Error('Use at least two real diagram stages, not generic text cards');
  if(required.length&&valid.filter(s=>required.includes(s.panel.kind)).length<2)throw Error('Choose the available scientific model for the selected concept');
  checkEnergySequence(checked.steps);
  // For a known exact model, reject inconsistent input values. Illustrative
  // values remain clearly marked as examples by the grounding layer.
  for(const s of valid){
   const known=reference?.steps?.find(r=>r.panel?.kind===s.panel.kind&&r.panel.data.phase===s.panel.data.phase);
   if(known&&s.panel.kind==='energy'&&/Using the stated/.test(reference.description)){
    for(const k of ['mass','height','speed'])if(s.panel.data[k]!==known.panel.data[k])throw Error('Use the exact known question parameters');
   }
  }
  return compileTemplate(input,checked,{includeQuiz:false});
 }
 if(required.length)throw Error('Use the computed simulation rather than guessing coordinates');
 const graphNeed=graphRequirements(input.question,input.context);
 if(graphNeed){
  const graphs=(raw.steps||[]).filter(s=>s.graph).map(s=>s.graph);
  const kinds=new Set(graphs.flatMap(g=>(g.overlays||[]).map(o=>o.kind)));
  if(!graphs.length||raw.steps.some(s=>!s.graph&&s.objects?.some(o=>o.type!=='text')))throw Error('Use the step-level graph for all diagrams in this lesson; never draw mathematical curves, axes or slope lines by hand. Use equations for symbolic stages.');
  if(graphNeed==='area'&&!kinds.has('area'))throw Error('Include the computed area overlay with the actual integration bounds');
  if(graphNeed==='tangent'&&!kinds.has('tangent')&&!kinds.has('secant'))throw Error('Include the computed tangent or secant overlay attached to the function');
  if(graphNeed==='slopes'&&!(kinds.has('secant')&&kinds.has('tangent'))&&!(kinds.has('area')&&kinds.has('rectangle')))throw Error('Compare computed tangent and secant slopes on the same function, or show computed upper and lower bounding areas');
 }
 if(genericLabels(raw))throw Error('Show the actual concept, not quiz-navigation labels');
 const expanded=raw.steps.map(expandParametricStep);
 const normalized=normalizeDirectLesson({...raw,steps:expanded},input);
 if(normalized.steps.length!==expanded.length)throw Error('Every stage needs a complete diagram');
 for(let i=0;i<expanded.length;i++){
  const step=expanded[i];
  if(!step.computedFrames)continue;
  // Sanitize and validate every generated frame, not only the first one.
  const sampled=step.computedFrames.map(objects=>{
   const frame=normalizeDirectLesson({...raw,steps:[{...step,objects}]},input).steps[0];
   if(!frame||frame.objects.length!==objects.length)throw Error('Computed scene contains an invalid object or empty diagram');
   return frame.objects;
  });
  normalized.steps[i].computedFrames=sampled;
 }
 if(normalized.steps.length<2)throw Error('Need at least two usable visual states');
 const issue=lessonQualityIssue(normalized,input.question,input.context);
 if(issue)throw Error(issue);
 validateVisual(normalized);
 return {...applyForestPalette(normalized),engine:'direct',presentation:'generated',fallback:false};
}
export function availableReference(input){
 const reference=curatedTemplate(input);
 return {reference,required:numericalKinds(reference)};
}
