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
  assert.ok(l.steps.length>=3);assert.ok(l.steps.every(s=>!s.objects.length));if(title==='Balanced forces')assert.ok(l.steps.every(s=>s.panel.kind==='motion'));else assert.equal(l.steps.at(-1).panel.items[1].value,'B');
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
test('V3 endpoint asks model for semantic data and never uses returned SVG; falls back to quiz answer',async t=>{
 const original=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test';t.after(()=>{if(original===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=original});
 let result=plan(),calls=0;
 t.mock.method(globalThis,'fetch',async (_url,options)=>{calls++;const req=JSON.parse(options.body);assert.ok(req.generationConfig.responseJsonSchema);assert.match(req.contents[0].parts[0].text,/no genuine diagram/);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(result)}]}}]})});
 const good=await generateAnimationLesson(input('Algebra'));assert.equal(good.presentation,'template');assert.equal(good.fallback,false);assert.equal(calls,1);
 result={renderer:'svg',steps:[{objects:[]}]};const bad=await generateAnimationLesson(input('Algebra'));assert.equal(bad.fallback,true);assert.equal(bad.steps[0].panel.items[1].value,'B');assert.equal(calls,2);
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
