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
