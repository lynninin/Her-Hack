import test from 'node:test';
import assert from 'node:assert/strict';
import {curatedTemplate,compileTemplate,fallbackLesson} from '../backend/templateAnimations.js';
import {validTeachingPlan,validateTemplateLesson} from '../frontend/animations/templateContract.js';
import {validateVisual} from '../frontend/animations/visualRenderer.js';
import {createAnimationReuse} from '../backend/animationReuse.js';
import {generateAnimationLesson} from '../backend/gemini.js';
const input=(title)=>({question:'Explain '+title+' in a short visual lesson.',conceptId:'test',engine:'v3',context:'Question: Which is correct?\nI answered: A\nCorrect: B'});
test('curated lifecycle, linked-list, force, chronology, and reaction use meaningful concrete states without model geometry',()=>{
 for(const title of ['Constructors and Destructors','Linked list insertion','Balanced forces','Historical timeline','Photosynthesis']){
  const l=curatedTemplate(input(title));assert.ok(l,title);assert.equal(l.fallback,false);assert.equal(validateVisual(l),l);assert.equal(validateTemplateLesson(l),l);
  assert.ok(l.steps.length>=3);assert.ok(l.steps.every(s=>!s.objects.length));assert.ok(l.steps.every(s=>['motion','flow'].includes(s.panel.kind)));
 }
 const l=curatedTemplate(input('Constructors and Destructors'));
 assert.match(l.steps[1].formula,/new int/);assert.match(l.steps[3].formula,/delete\[\]/);assert.equal(l.steps[2].panel.items[1].value,'[9, 2, 3]');
});
const step=(n)=>({description:'Concrete explanation '+n,panel:{kind:'equation',heading:'Step '+n,items:[{label:'Equation',value:'x = '+n}]}});
const plan=()=>({description:'Algebra: solve step by step',steps:[step(1),step(2),step(3)]});
test('semantic contract rejects arbitrary layout, repeated states, long strings and invalid panel counts',()=>{
 for(const change of [p=>p.steps[0].panel.x=200,p=>p.steps[0].objects=[],p=>p.steps[1]=p.steps[0],p=>p.steps[0].panel.items[0].value='x'.repeat(111),p=>p.steps[0].panel.kind='reaction']){
   const p=plan();change(p);assert.equal(validTeachingPlan(p),false);assert.throws(()=>compileTemplate(input('Algebra'),p));
 }
 assert.ok(validTeachingPlan(plan()));
});
test('V4 repairs bad plans using Gemini, validates second response, and keeps review if both fail',async t=>{
 const original=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test';t.after(()=>{if(original===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=original});
 const flow=()=>({description:'Algebra: follow variable values',steps:[1,2,3].map(n=>({description:'Algebra: evaluate expression '+n,panel:{kind:'flow',heading:'Evaluate '+n,items:[{label:'Value',value:String(n)}],data:{nodes:[{label:'Input',detail:String(n)},{label:'Output',detail:String(n*2)}],links:[{from:0,to:1,label:'multiply by 2'}],focus:1}}}))});
 let calls=0,mode='repair';
 t.mock.method(globalThis,'fetch',async (_url,options)=>{calls++;const req=JSON.parse(options.body);assert.equal(req.generationConfig.responseMimeType,'application/json');assert.equal(req.generationConfig.responseJsonSchema,undefined);assert.match(req.contents[0].parts[0].text,/flow/);if(calls===2||calls>3)assert.match(req.contents[0].parts[0].text,/REPAIR REQUIRED/);const result=mode==='repair'&&calls%2===0?flow():{renderer:'svg',steps:[{objects:[]}]};return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(result)}]}}]})});
 const good=await generateAnimationLesson(input('Algebra'));assert.equal(good.fallback,false);assert.ok(good.steps.every(s=>s.panel.kind==='flow'));assert.equal(calls,2);
 mode='fail';const bad=await generateAnimationLesson(input('Algebra'));assert.equal(bad.fallback,true);assert.ok(bad.steps.every(s=>s.panel.kind==='comparison'));assert.equal(bad.steps[0].panel.items[1].value,'B');assert.equal(calls,5);
});
test('fallback does not cache failed generation, so retry works immediately',async()=>{
 const r=fallbackLesson(input('Algebra'));assert.equal(r.fallback,true);validateTemplateLesson(r);
 let calls=0;const get=createAnimationReuse(async()=>++calls===1?r:compileTemplate(input('Algebra'),plan()));const sid='11111111-1111-4111-8111-111111111111';
 assert.equal((await get(sid,input('Algebra'))).fallback,true);assert.equal((await get(sid,input('Algebra'))).fallback,false);
});
test('HTTP V3 returns the typed lifecycle lesson and preserves concept ID',async()=>{
 const {app}=await import('../backend/server.js');const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/animation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input('Constructors and Destructors'))});assert.equal(res.status,200);const l=await res.json();assert.equal(l.conceptId,'test');assert.equal(l.engine,'v3');assert.equal(l.presentation,'template');validateTemplateLesson(l);}finally{await new Promise(r=>server.close(r))}
});
