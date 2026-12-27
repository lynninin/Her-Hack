import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAnimationLesson} from '../backend/gemini.js';
import {forestPalette,applyForestPalette} from '../frontend/animations/forestPalette.js';
import {requestReviewAnimation} from '../frontend/animations/reviewAnimation.js';
const mockScene=(x)=>({description:'Disk moves down a ramp using the gravitational component.',duration:4000,objects:[{id:'disk',type:'circle',position:{x,y:200},dimensions:{radius:20},color:'#ff0000'},{id:'ramp',type:'line',position:{x:100,y:130},dimensions:{dx:500,dy:220,strokeWidth:3},color:'#78917a'}]});
const spec={conceptId:'ignored',title:'Rolling motion',description:'Compare rolling motion.',renderer:'svg',steps:[mockScene(170),mockScene(250),mockScene(350)]};
test('direct mode calls Gemini for a previously curated topic, retains geometry and forces existing palette',async t=>{
 const old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test';t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old});
 let count=0;
 t.mock.method(globalThis,'fetch',async(_,opts)=>{count++;const prompt=JSON.parse(opts.body).contents[0].parts[0].text;assert.match(prompt,/existing palette colors/);assert.match(prompt,/Rolling motion/);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(spec)}]}}]})});
 const result=await generateAnimationLesson({engine:'direct',conceptId:'rolling',question:'Explain Rolling motion in a short visual lesson.',context:'Question: Disk rolls down a ramp.'});
 assert.equal(count,1);assert.equal(result.engine,'direct');assert.equal(result.presentation,'generated');assert.equal(result.conceptId,'rolling');
 assert.deepEqual(result.steps.map(s=>s.objects[0].position.x),[170,250,350]);assert.ok(result.steps.every(s=>s.objects.every(o=>forestPalette.includes(o.color))));
 assert.equal(applyForestPalette(spec).steps[0].objects[1].color,'#78917a');
});
test('actual quiz path sends direct mode even for a prewritten topic and preserves generated scene',async t=>{
 const expected={...applyForestPalette(spec),engine:'direct',presentation:'generated',fallback:false,conceptId:'rolling'};
 t.mock.method(globalThis,'fetch',async(_,opts)=>{const req=JSON.parse(opts.body);assert.equal(req.engine,'direct');assert.match(req.context,/Disk rolls down/);return Response.json(expected)});
 const actual=await requestReviewAnimation({id:'rolling',title:'Rolling motion',summary:'Disk rolls down a ramp.',mistakes:[]});
 assert.equal(actual.engine,'direct');assert.equal(actual.steps[1].objects[0].position.x,250);
});

test('direct recovery preserves useful diagrams, fixes invalid colors and tolerates incomplete frames',async t=>{
 const old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test';t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old});
 let calls=0;
 const partial=structuredClone(spec);
 partial.steps[0].duration='4000';partial.steps[0].objects[0].color='red';
 partial.steps[1].objects[0].color='#0000ff';partial.steps[1].objects[1].dimensions.strokeWidth=undefined;
 partial.steps[2].objects.push({id:'bad',type:'rectangle',position:{x:100},color:'#ff8800'});
 partial.steps.unshift({description:'Incomplete frame',objects:[]});
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(partial)}]}}]})});
 const result=await generateAnimationLesson({engine:'direct',conceptId:'rolling',question:'Explain Rolling motion in a short visual lesson.',context:'Question: Disk rolls down a ramp.'});
 assert.equal(calls,1);assert.deepEqual(result.steps.map(s=>s.objects[0].position.x),[170,250,350]);
 assert.ok(result.steps.every(s=>s.objects.every(o=>forestPalette.includes(o.color))));
 assert.ok(!forestPalette.some(c=>['#386c94','#aa7136','#ba8048','#0000ff','#ff0000','#ff8800'].includes(c)));
});

test('503 recovery switches provider model and keeps a real simulation if provider remains unavailable',async t=>{
 const old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test';t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old});
 const models=[];
 t.mock.method(globalThis,'fetch',async url=>{models.push(String(url));return Response.json({error:{status:'UNAVAILABLE'}},{status:503})});
 const input={engine:'direct',conceptId:'rolling',question:'Explain Rolling motion in a short visual lesson.',context:'Question: A solid disk and hoop roll without slipping down the same incline. Which reaches the bottom first?'};
 const lesson=await generateAnimationLesson(input);
 assert.equal(models.length,3);assert.notEqual(models[0],models[1]);
 assert.equal(lesson.presentation,'template');assert.equal(lesson.fallback,false);assert.ok(lesson.steps.some(s=>s.panel.kind==='rolling'));
});

test('quiz accepts verified dynamic fallback rather than showing no-visual notes',async t=>{
 const {curatedTemplate}=await import('../backend/templateAnimations.js');
 const result=curatedTemplate({conceptId:'rolling',question:'Explain Rolling motion in a short visual lesson.',context:'Question: A disk and hoop roll without slipping down the same incline.'});
 assert.ok(result);
 t.mock.method(globalThis,'fetch',async()=>Response.json(result));
 const actual=await requestReviewAnimation({id:'rolling',title:'Rolling motion',summary:'A disk and hoop roll without slipping down the same incline.',mistakes:[]});
 assert.equal(actual.presentation,'template');assert.equal(actual.fallback,false);
});
