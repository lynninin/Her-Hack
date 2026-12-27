import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAnimationLesson} from '../backend/gemini.js';
import {energyPlan} from '../frontend/animations/energyModel.js';
import {compileHybridPlan,plannerPrompt} from '../backend/hybridAnimation.js';
const raw=(title,verbs)=>({presentation:'storyboard',title,description:title+' explained.',steps:verbs.map((description,i)=>({description,duration:3500,objects:[{id:'subject',type:'circle',position:{x:120+i*110,y:220},dimensions:{radius:20},color:'#ff8800',label:title.split(' ')[0]}]}))});
const input=(title,context)=>({engine:'hybrid',conceptId:'test',question:'Explain '+title+' in a short visual lesson.',context});
function provider(t,produce){
 const old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test';t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old});
 t.mock.method(globalThis,'fetch',async(_,opts)=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify(produce(JSON.parse(opts.body).contents[0].parts[0].text))}]}}]}));
}
test('energy question asks Gemini to plan, then uses a numerical model rather than bars',async t=>{
 const q=input('Conservation of Mechanical Energy','Question: What happens to gravitational and kinetic energy at the bottom?');
 let calls=0;provider(t,prompt=>{calls++;assert.match(prompt,/Question: What happens/);assert.match(prompt,/numerical model is available/);return {...energyPlan(q),presentation:'simulation'}});
 const result=await generateAnimationLesson(q);assert.equal(calls,1);assert.equal(result.steps[1].panel.kind,'energy');assert.equal(result.steps[1].panel.data.phase,'descend');
});
test('same general Gemini planning route generates custom visual state changes for multiple subjects',async t=>{
 const topics=[
 ['Cell division','Question: How does a chromosome move during mitosis?',['Chromosome is copied.','Chromosome moves toward the pole.','Chromosome arrives.']],
 ['Linked list pointers','Question: How does a node move in a list?',['Linked node starts.','Linked node changes reference.','Linked node settles.']],
 ['Historical migration','Question: How does a population move between settlements?',['Historical migration begins.','Historical migration follows a route.','Historical migration reaches a settlement.']],
 ['Chemical diffusion','Question: What happens to particles during diffusion?',['Chemical particles begin concentrated.','Chemical particles spread.','Chemical particles distribute.']]
 ];
 let i=0;provider(t,prompt=>{const [title,context,verbs]=topics[i++];assert.ok(prompt.includes(context));assert.ok(prompt.includes(title));assert.match(prompt,/Understand|understand/);return raw(title,verbs)});
 for(const [title,context] of topics){const result=await generateAnimationLesson(input(title,context));assert.equal(result.presentation,'generated');assert.equal(result.steps.length,3);assert.equal(result.steps[0].objects[0].position.x,120);assert.notEqual(result.steps[0].objects[0].color,'#ff8800')}
 assert.equal(i,topics.length);
});
test('reject fake quiz flow, repeated states and contradictory energy model',()=>{
 const q=input('Conservation of Mechanical Energy','Question: A block slides from top to bottom.');
 const e={...energyPlan(q),presentation:'simulation'};
 e.steps[1].panel.data.mass=9;
 assert.throws(()=>compileHybridPlan(e,q,{required:['energy']}),/same parameters/);
 const other=input('Cell division','Question: What happens during mitosis?');
 const bad=raw('Cell division',['Cell division starts.','Cell division continues.','Cell division ends.']);bad.steps[0].objects[0].label='Your answer';
 assert.throws(()=>compileHybridPlan(bad,other),/quiz-navigation/);
 assert.match(plannerPrompt(other),/biology, chemistry, computer science/);
});
test('repeated provider failures preserve a real verified model instead of empty bars',async t=>{
 const old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test';t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old});
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({error:{status:'UNAVAILABLE'}},{status:503})});
 const result=await generateAnimationLesson(input('Conservation of Mechanical Energy','Question: How is energy converted?'));
 assert.equal(calls,3);assert.equal(result.steps[1].panel.kind,'energy');
});
