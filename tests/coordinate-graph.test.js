import test from 'node:test';
import assert from 'node:assert/strict';
import {coordinateGraphFrames} from '../backend/coordinateGraph.js';
import {compileHybridPlan} from '../backend/hybridAnimation.js';
import {validateVisual} from '../frontend/animations/visualRenderer.js';
const graph={expression:'1/x',xMin:1,xMax:4,yMin:0,yMax:1.2};
const object=(frame,id)=>frame.find(o=>o.id===id);
test('computed integral area has a real baseline, curve, axes and increasing bound',()=>{
 const frames=coordinateGraphFrames({...graph,overlays:[{kind:'area',a:1,b:[1.1,4]}]});
 const start=object(frames[0],'graph_overlay_area_0'),end=object(frames[16],'graph_overlay_area_0');
 assert.ok(object(frames[0],'graph_x_axis'));assert.ok(object(frames[0],'graph_y_axis'));
 assert.ok(object(frames[0],'graph_curve_0'));
 assert.equal(end.dimensions.fillOpacity,.23);
 const pts=end.dimensions.points;assert.deepEqual(pts[0],pts.at(-1));
 assert.equal(pts[0].y,350);assert.equal(pts.at(-2).y,350);
 assert.ok(Math.max(...pts.map(p=>p.x))>Math.max(...start.dimensions.points.map(p=>p.x)));
});
test('secant ends and rectangle heights derive from the same function',()=>{
 const f=coordinateGraphFrames({...graph,overlays:[{kind:'rectangle',a:1,b:4,endpoint:'left'},{kind:'rectangle',a:1,b:4,endpoint:'right'},{kind:'secant',a:1,b:4}]})[0];
 const left=object(f,'graph_overlay_rectangle_0').dimensions.points[1];
 const right=object(f,'graph_overlay_rectangle_1').dimensions.points[1];
 assert.ok(left.y<right.y);
 const sec=object(f,'graph_overlay_secant_2');
 assert.equal(sec.position.y,left.y);
 assert.ok(Math.abs(sec.position.y+sec.dimensions.dy-right.y)<1e-9);
});
test('tangent sign changes from negative to zero to positive and follows the parabola',()=>{
 const frames=coordinateGraphFrames({expression:'x^2',xMin:-2,xMax:2,yMin:0,yMax:5,overlays:[{kind:'tangent',at:[-2,2]}]});
 const get=i=>object(frames[i],'graph_overlay_tangent_0').dimensions.dy;
 assert.ok(get(0)>0);assert.equal(get(8),0);assert.ok(get(16)<0);
});
test('unbounded areas, false tangent locations and invalid domains are rejected',()=>{
 assert.throws(()=>coordinateGraphFrames({...graph,overlays:[{kind:'area',a:0,b:4}]}));
 assert.throws(()=>coordinateGraphFrames({...graph,overlays:[{kind:'tangent',at:8}]}));
 assert.throws(()=>coordinateGraphFrames({...graph,expression:'alert(1)'}));
});
test('graph-only stages compile into a valid generated storyboard',()=>{
 const spec=compileHybridPlan({presentation:'storyboard',title:'Integral area',description:'Area under the curve',steps:[1.2,2,4].map(b=>({description:'Area up to '+b,graph:{...graph,overlays:[{kind:'area',a:1,b}]}}))},{question:'Explain Integral area in a short visual lesson.',conceptId:'area',context:'Question: Show area under 1/x.'});
 assert.equal(spec.steps.length,3);validateVisual(spec);assert.equal(spec.steps[2].computedFrames.length,17);
});
test('a floating curve or disconnected slope cannot pass a graph explanation',async()=>{
 const {lessonQualityIssue}=await import('../frontend/animations/lessonQuality.js');
 const curve={id:'curve',type:'polyline',position:{x:100,y:150},dimensions:{points:[{x:0,y:0},{x:20,y:40},{x:80,y:70},{x:160,y:80},{x:260,y:85}],strokeWidth:3},color:'#284b36'};
 const spec={title:'Improper Integral',steps:[{objects:[curve],formula:'Total Area = 1'}]};
 assert.match(lessonQualityIssue(spec,'Explain Improper Integral in a short visual lesson.'),/coordinate system/);
 const slope={id:'slope',type:'line',position:{x:300,y:150},dimensions:{dx:70,dy:50,strokeWidth:2},color:'#284b36'};
 assert.match(lessonQualityIssue({title:'Mean Value Theorem',steps:[{objects:[slope]},{objects:[{...slope,position:{x:500,y:200}}]}]},'Explain Mean Value Theorem in a short visual lesson.'),/coordinate system/);
});
test('symbolic derivations compile without decorative answer cards',async()=>{
 const q={conceptId:'ibp',question:'Explain Integration by Parts in a short visual lesson.',context:'Question: Integrate x e^(2x) using integration by parts.'};
 const spec=compileHybridPlan({presentation:'storyboard',title:'Integration by Parts',description:'Apply the product rule in reverse',steps:[{description:'Choose u and dv.',equations:['u = x','dv = e^(2x) dx']},{description:'Integrate dv.',equations:['v = ½e^(2x)','du = dx']},{description:'Substitute and integrate.',equations:['∫ x e^(2x) dx = ½x e^(2x) − ¼e^(2x) + C']}]},q);
 assert.ok(spec.steps.every(s=>s.objects.every(o=>o.type==='text')));
 const {lessonQualityIssue}=await import('../frontend/animations/lessonQuality.js');
 const card={id:'answer',type:'rectangle',position:{x:400,y:250},dimensions:{width:600,height:70},color:'#284b36',label:'½x e^(2x) − ¼e^(2x) + C'};
 assert.match(lessonQualityIssue({title:'Integration by Parts',steps:[{objects:[card]}]},q.question,q.context),/formula cards/);
});
test('area between two functions shares the same coordinate transformation',()=>{
 const frames=coordinateGraphFrames({expression:'x',referenceExpression:'x^2',xMin:0,xMax:1,yMin:0,yMax:1.2,overlays:[{kind:'area',a:0,b:1}]});
 const f=frames[0],region=object(f,'graph_overlay_area_0'),baseline=object(f,'graph_reference_curve');
 assert.ok(baseline);assert.ok(region.dimensions.points.length<=128);
 const pts=region.dimensions.points;assert.deepEqual(pts[0],pts.at(-1));
 assert.ok(pts.slice(66,-1).some(p=>p.y<350));
});
test('generated coordinate-looking shapes cannot bypass the computed graph contract',()=>{
 const input={question:'Explain Mean Value Theorem in a short visual lesson.',context:'Question: Compare secant and tangent slopes',conceptId:'mvt'};
 const r={type:'line',id:'secant',position:{x:0,y:0},dimensions:{dx:200,dy:50,strokeWidth:2},color:'#284b36'};
 const raw={presentation:'storyboard',title:'Mean Value Theorem',description:'Slopes',steps:[{description:'Show secant',objects:[r]},{description:'Show tangent',objects:[{...r,id:'tangent'}]}]};
 assert.throws(()=>compileHybridPlan(raw,input),/step-level graph/);
 const valid=compileHybridPlan({...raw,steps:[{description:'Example a=1 and b=4.',graph:{expression:'ln(x)',xMin:1,xMax:4,yMin:0,yMax:1.5,overlays:[{kind:'secant',a:1,b:4},{kind:'tangent',at:[1,4]}]}},{description:'Apply the theorem.',equations:['1/b < (ln(b)-ln(a))/(b-a) < 1/a']}]},input);
 assert.ok(valid.steps[0].computedFrames);
});
test('graph-based questions receive a focused graph contract instead of competing drawing formats',async()=>{
 const {plannerPrompt}=await import('../backend/hybridAnimation.js');
 const prompt=plannerPrompt({question:'Explain Mean Value Theorem in a short visual lesson.',context:'Question: Compare the slopes for ln(x).'});
 assert.match(prompt,/Use both a secant and a matching tangent/);
 assert.match(prompt,/Compare the slopes for ln\(x\)/);
 assert.doesNotMatch(prompt,/FORM A|FORM B/);
});
test('symbolic questions receive a concise equation contract',async()=>{
 const {plannerPrompt}=await import('../backend/hybridAnimation.js');
 const prompt=plannerPrompt({question:'Explain Integration by Parts in a short visual lesson.',context:'Question: Integrate x e^(2x).'});
 assert.match(prompt,/worked equation sequence/);assert.match(prompt,/verify by differentiating/);assert.doesNotMatch(prompt,/FORM A|FORM B/);
});
test('mean value theorem matching point is solved, not guessed',()=>{
 const f=coordinateGraphFrames({expression:'ln(x)',xMin:1,xMax:3,yMin:0,yMax:1.5,overlays:[{kind:'secant',a:1,b:3},{kind:'tangent',matchSecant:true,a:1,b:3}]})[0];
 assert.equal(object(f,'graph_overlay_secant_0').label,object(f,'graph_overlay_tangent_1').label);
 const c=object(f,'graph_overlay_tangent_1_point').position.x;
 const x=1+(c-122)*2/552;
 assert.ok(Math.abs(x-2/Math.log(3))<1e-8);
});
test('an integral may animate from a zero-width area',()=>{
 const f=coordinateGraphFrames({...graph,overlays:[{kind:'area',a:1,b:[1,4]}]});
 assert.equal(f.length,17);
});
