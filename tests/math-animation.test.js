import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import {cubicInflectionLesson} from '../backend/mathAnimations.js';
import {validateVisual} from '../frontend/animations/visualRenderer.js';
import {validatePlaygroundJson} from '../frontend/animations/playgroundValidation.js';
import {fitLessonToCanvas} from '../frontend/animations/sceneLayout.js';
const schema=JSON.parse(readFileSync(new URL('../frontend/animations/visualSchema.json',import.meta.url),'utf8'));
const ajv=new Ajv2020().compile(schema);
test('reported cubic inflection problem renders a real graph and the exact point',()=>{
  const spec=cubicInflectionLesson({question:'Explain finding inflection points',conceptId:'c1',context:'Question: Find the inflection point of f(x) = x^3 - 6x^2 + 11x - 6.\nI answered: 1\nCorrect: 2'});
  assert.ok(spec);assert.equal(spec.conceptId,'c1');assert.equal(ajv(spec),true);assert.deepEqual(validatePlaygroundJson(spec,schema),[]);assert.equal(validateVisual(spec),spec);
  const last=spec.steps.at(-1);assert.match(last.description,/from − to \+ at x = 2/);assert.match(last.description,/\(2, 0\)/);
  const point=last.objects.find(o=>o.id==='point');
  const left=last.objects.find(o=>o.id==='curve-left'),right=last.objects.find(o=>o.id==='curve-right');
  assert.deepEqual(left.dimensions.points.at(-1),right.dimensions.points[0]);
  assert.equal(left.dimensions.points.at(-1).x,point.position.x);assert.equal(left.dimensions.points.at(-1).y,point.position.y);
  assert.ok(last.objects.some(o=>o.label==='Concave down'));assert.ok(last.objects.some(o=>o.label==='Concave up'));
  assert.ok(last.objects.every(o=>o.type!=='rectangle'));
});
test('negative leading coefficient changes concavity in the opposite direction',()=>{
  const spec=cubicInflectionLesson({question:'Find inflection point for f(x) = -2x³ + 12x² - 5x + 4.'});
  assert.match(spec.steps.at(-1).description,/from \+ to − at x = 2/);
});
test('non-cubic and unsupported expressions fall back rather than invent a curve',()=>{
  assert.equal(cubicInflectionLesson({question:'Find the inflection point of f(x) = sin(x)'}),null);
  assert.equal(cubicInflectionLesson({question:'Find the inflection point of f(x) = x^4 + 2x'}),null);
  assert.equal(cubicInflectionLesson({question:'Find the inflection point of f(x) = x^3/(x+1)'}),null);
});
test('overflowing geometry is fitted using one stable transform across the lesson',()=>{
  const rect={type:'rectangle',position:{x:0,y:0},dimensions:{width:800,height:400}};
  const scene={steps:[{objects:[rect]},{objects:[{...rect,position:{x:800,y:450}}]}]};
  const fitted=fitLessonToCanvas(scene);
  for(const step of fitted.steps)for(const o of step.objects){
    assert.ok(o.position.x-o.dimensions.width/2>=23.999);
    assert.ok(o.position.x+o.dimensions.width/2<=776.001);
    assert.ok(o.position.y-o.dimensions.height/2>=23.999);
    assert.ok(o.position.y+o.dimensions.height/2<=426.001);
  }
  assert.equal(fitted.steps[0].objects[0].dimensions.width,fitted.steps[1].objects[0].dimensions.width);
});

test('animation endpoint returns computed cubic lesson without calling the model',async()=>{
  const {app}=await import('../backend/server.js');
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try {
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/animation',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:'Find the inflection point of f(x) = x^3 - 6x^2 + 11x - 6.',conceptId:'reported'})});
    assert.equal(response.status,200);
    const lesson=await response.json();
    assert.equal(lesson.conceptId,'reported');assert.match(lesson.steps.at(-1).description,/\(2, 0\)/);
    assert.equal(ajv(lesson),true);
  } finally { await new Promise(resolve=>server.close(resolve)); }
});

test('reported polar rose draws its four actual petals, correct bounds, shaded area and exact result',async()=>{
  const {polarRoseAreaLesson}=await import('../backend/mathAnimations.js');
  const {hasUsableCurve}=await import('../frontend/animations/lessonQuality.js');
  const spec=polarRoseAreaLesson({question:'Explain area of petals',conceptId:'rose',context:'Question: Find the area of one petal of r = 3*cos(2theta).\nI answered: 9 * pi / 2\nCorrect: 9 * pi / 8'});
  assert.ok(spec);assert.equal(ajv(spec),true);assert.deepEqual(validatePlaygroundJson(spec,schema),[]);assert.equal(validateVisual(spec),spec);
  assert.ok(hasUsableCurve(spec));
  const first=spec.steps[0], petals=first.objects.filter(o=>o.id.startsWith('petal-'));
  assert.equal(petals.length,4);
  for(const p of petals){
    assert.equal(p.dimensions.points.length,65);
    assert.deepEqual(p.dimensions.points[0],{x:0,y:0}); // -0 is geometrically equivalent
    assert.deepEqual(p.dimensions.points.at(-1),{x:0,y:0});
  }
  const last=spec.steps.at(-1), chosen=last.objects.find(o=>o.id==='petal-0');
  assert.ok(chosen.dimensions.fillOpacity>0);
  assert.match(spec.steps[1].formula,/−π\/4 ≤ θ ≤ π\/4/);
  assert.equal(last.formula,'A = 9π/8');
  assert.match(last.description,/all 4 petals/);
});
test('rose template supports other sine/cosine coefficients and refuses ambiguous total-area tasks',async()=>{
  const {polarRoseAreaLesson}=await import('../backend/mathAnimations.js');
  const a=polarRoseAreaLesson({question:'Find area of one petal of r = 4 sin(3θ).'});
  assert.ok(a);assert.equal(a.steps[0].objects.filter(o=>o.id.startsWith('petal-')).length,3);
  assert.equal(a.steps[1].formula,'0 ≤ θ ≤ π/3');
  assert.equal(a.steps.at(-1).formula,'A = 4π/3');
  assert.equal(polarRoseAreaLesson({question:'Find total area of all petals of r=3cos(2θ)'}),null);
  assert.equal(polarRoseAreaLesson({question:'Find area of one petal of r=3cos(2θ)+1'}),null);
});
test('empty axes or collinear fake curves do not pass the visual quality gate',async()=>{
  const {requestsCurve,hasUsableCurve}=await import('../frontend/animations/lessonQuality.js');
  assert.equal(requestsCurve('Area of one petal','r=3cos(2θ)'),true);
  assert.equal(hasUsableCurve({steps:[{objects:[{type:'line'},{type:'text'}]}]}),false);
  assert.equal(hasUsableCurve({steps:[{objects:[{type:'polyline',dimensions:{points:Array.from({length:8},(_,i)=>({x:i,y:i}))}}]}]}),false);
});
test('polar rose endpoint computes lesson independently of Gemini',async()=>{
  const {app}=await import('../backend/server.js');
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try {
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/animation',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:'Find the area of one petal of r = 3 cos(2θ).',conceptId:'reported-rose'})});
    assert.equal(res.status,200);const s=await res.json();assert.equal(s.steps.at(-1).formula,'A = 9π/8');assert.ok(ajv(s));
  } finally { await new Promise(resolve=>server.close(resolve)); }
});

test('finite 0/0 limits compute repeated derivatives and actual two-sided graphs', async()=>{
  const {finiteLimitLesson}=await import('../backend/limitAnimations.js');
  const {lessonQualityIssue}=await import('../frontend/animations/lessonQuality.js');
  for(const [q,answer] of [
    ['Evaluate the limit as x approaches 0 of (sin(x) − x) / x³ using L’Hôpital’s rule.','−1/6'],
    ['Find the limit as x approaches 0 of (1-cos(x))/x².','1/2'],
    ['Find the limit as x approaches 2 of (x²-4)/(x-2).','4'],
    ['Find the limit as x approaches 0 of sin(x)/x.','1'],
  ]){
    const s=finiteLimitLesson({question:q});assert.ok(s,q);assert.ok(ajv(s),JSON.stringify(ajv.errors));assert.equal(lessonQualityIssue(s,q),null);
    assert.ok(s.steps.at(-1).formula.endsWith('→ '+answer),s.steps.at(-1).formula);
    assert.ok(s.steps.every(step=>step.objects.filter(o=>o.type==='polyline').length===2));
  }
  assert.equal(finiteLimitLesson({question:'Find the limit as x approaches 0 of 1/x.'}),null);
  assert.equal(finiteLimitLesson({question:'Find the limit as x approaches 0 of unknown(x)/x.'}),null);
});
test('quality gate rejects empty axes, unrelated concept, empty frames and static slides across subjects',async()=>{
  const {lessonQualityIssue}=await import('../frontend/animations/lessonQuality.js');
  const line=(id,x,y,dx,dy)=>({id,type:'line',position:{x,y},dimensions:{dx,dy,strokeWidth:2},color:'#123456'});
  const axes=[line('horizontal',50,200,400,0),line('vertical',250,50,0,300)];
  const empty={title:'Limits',steps:[{objects:axes}]};
  assert.match(lessonQualityIssue(empty,'Explain Limits in a short visual lesson'),/Empty coordinate/);
  assert.match(lessonQualityIssue({...empty,title:'First Derivative Test'},'Explain Limits in a short visual lesson'),/title/);
  assert.match(lessonQualityIssue({title:'Physics',steps:[{objects:[]}]},'Physics'),/no explanatory/);
  const s={objects:[line('force',90,100,50,40)]};
  assert.match(lessonQualityIssue({title:'Physics',steps:[s,s]},'Physics'),/progression/);
  assert.equal(lessonQualityIssue({title:'Algebra',steps:[{objects:[],formula:'x + 2 = 5'},{objects:[],formula:'x = 3'}]},'Algebra'),null);
});
