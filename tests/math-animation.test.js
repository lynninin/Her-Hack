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
