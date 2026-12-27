import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAnimationLesson} from '../backend/gemini.js';
import {energyPlan} from '../frontend/animations/energyModel.js';
import {compileHybridPlan,plannerPrompt} from '../backend/hybridAnimation.js';
const intent={answer:'The process changes the state.',method:'Moving scene',change:'Objects change position',checks:['Motion represents the process']};
const raw=(title,verbs)=>({teachingPlan:intent,presentation:'storyboard',title,description:title+' explained.',steps:verbs.map((description,i)=>({description,duration:3500,objects:[{id:'subject',type:'circle',position:{x:120+i*110,y:220},dimensions:{radius:20},color:'#ff8800',label:title.split(' ')[0]}]}))});
const input=(title,context)=>({engine:'hybrid',conceptId:'test',question:'Explain '+title+' in a short visual lesson.',context});
function provider(t,produce){
 const old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test';t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old});
 t.mock.method(globalThis,'fetch',async(_,opts)=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify(produce(JSON.parse(opts.body).contents[0].parts[0].text))}]}}]}));
}
test('energy question asks Gemini to plan, then uses a numerical model rather than bars',async t=>{
 const q=input('Conservation of Mechanical Energy','Question: What happens to gravitational and kinetic energy at the bottom?');
 let calls=0;provider(t,prompt=>{calls++;assert.match(prompt,/Question: What happens/);if(prompt.startsWith('You are an independent'))return {approved:true,issues:[]};assert.match(prompt,/numerical model is available/);return {...energyPlan(q),teachingPlan:intent,presentation:'simulation'}});
 const result=await generateAnimationLesson(q);assert.equal(calls,2);assert.equal(result.steps[1].panel.kind,'energy');assert.equal(result.steps[1].panel.data.phase,'descend');
});
test('same general Gemini planning route generates custom visual state changes for multiple subjects',async t=>{
 const topics=[
 ['Cell division','Question: How does a chromosome move during mitosis?',['Chromosome is copied.','Chromosome moves toward the pole.','Chromosome arrives.']],
 ['Linked list pointers','Question: How does a node move in a list?',['Linked node starts.','Linked node changes reference.','Linked node settles.']],
 ['Historical migration','Question: How does a population move between settlements?',['Historical migration begins.','Historical migration follows a route.','Historical migration reaches a settlement.']],
 ['Chemical diffusion','Question: What happens to particles during diffusion?',['Chemical particles begin concentrated.','Chemical particles spread.','Chemical particles distribute.']]
 ];
 let i=0;provider(t,prompt=>{if(prompt.startsWith('You are an independent'))return {approved:true,issues:[]};const [title,context,verbs]=topics[i++];assert.ok(prompt.includes(context));assert.ok(prompt.includes(title));assert.match(prompt,/Understand|understand/);return raw(title,verbs)});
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
test('independent expert rejects an incorrect scene and the generator receives repair feedback',async t=>{
 const q=input('Chemical diffusion','Question: What happens to particles during diffusion?');
 const verbs=['Particles begin concentrated.','Particles move apart.','Particles distribute evenly.'];
 let generation=0,review=0;
 provider(t,prompt=>{
  if(prompt.startsWith('You are an independent')){
   assert.match(prompt,/Actual generated animation/);assert.match(prompt,/What happens to particles/);
   return ++review===1?{approved:false,issues:['Stage 2 moves all particles to one side; show spreading in both directions.']}:{approved:true,issues:[]};
  }
  if(++generation===2)assert.match(prompt,/show spreading in both directions/);
  return raw('Chemical diffusion',verbs);
 });
 const result=await generateAnimationLesson(q);
 assert.equal(generation,2);assert.equal(review,2);assert.equal(result.fallback,false);
});
test('unverified arbitrary diagrams never become successful lessons',async t=>{
 const q=input('Cell Signaling','Question: What does a membrane receptor do?');
 provider(t,prompt=>prompt.startsWith('You are an independent')?{approved:false,issues:['Missing receptor and signal']}:raw('Cell Signaling',['Signal starts.','Signal moves.','Signal ends.']));
 const result=await generateAnimationLesson(q);assert.equal(result.fallback,true);
});
test('Gemini may choose a custom visual rather than a topic-name based numerical model',async t=>{
 const q=input('Conservation of Mechanical Energy','Question: Explain the energy transfers during a bouncing ball that loses energy as heat.');
 let generation=0,review=0;
 provider(t,prompt=>{
  if(prompt.startsWith('You are an independent')){review++;return {approved:true,issues:[]};}
  generation++;
  return raw('Conservation of Mechanical Energy',['Ball begins high.','Ball bounces lower.','Ball loses energy as heat.']);
 });
 const result=await generateAnimationLesson(q);
 assert.equal(generation,1);assert.equal(review,1);assert.equal(result.presentation,'generated');
});
test('an opaque body cannot cover a smaller object drawn earlier',()=>{
 const q=input('Cell structure','Question: Where is the nucleus inside a cell?');
 const scene=raw('Cell structure',['Nucleus starts.','Nucleus moves.','Nucleus ends.']);
 for(const s of scene.steps){
  s.objects.push({id:'opaque',type:'rectangle',position:{...s.objects[0].position},dimensions:{width:90,height:90},color:'#497957',label:'Cell'});
 }
 assert.throws(()=>compileHybridPlan(scene,q),/complete diagram|explanatory content|foreground/);
});
test('an otherwise usable scene missing planning metadata is independently reviewed instead of rejected',async t=>{
 const q=input('Photosynthesis','Question: How does photosynthesis use light and carbon dioxide?');
 let reviewed=0;
 provider(t,prompt=>{
  if(prompt.startsWith('You are an independent')){reviewed++;assert.match(prompt,/Teaching plan: null/);return {approved:true,issues:[]}}
  const scene=raw('Photosynthesis',['Light arrives.','Carbon dioxide enters.','Sugar forms.']);delete scene.teachingPlan;return scene;
 });
 const result=await generateAnimationLesson(q);assert.equal(reviewed,1);assert.equal(result.presentation,'generated');
});
test('temporary 503 from the independent reviewer retries the same generated scene',async t=>{
 const old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test';t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old});
 const q=input('Cell division','Question: How does a chromosome move during mitosis?');
 let generated=0,reviews=0,firstReview;
 const output=value=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify(value)}]}}]});
 t.mock.method(globalThis,'fetch',async(_,opts)=>{
  const prompt=JSON.parse(opts.body).contents[0].parts[0].text;
  if(prompt.startsWith('You are an independent')){
   if(++reviews===1){firstReview=prompt;return Response.json({error:{status:'UNAVAILABLE'}},{status:503});}
   assert.equal(prompt,firstReview);return output({approved:true,issues:[]});
  }
  generated++;return output(raw('Cell division',['Chromosome begins.','Chromosome moves.','Chromosome arrives.']));
 });
 const result=await generateAnimationLesson(q);
 assert.equal(generated,1);assert.equal(reviews,2);assert.equal(result.fallback,false);
});
