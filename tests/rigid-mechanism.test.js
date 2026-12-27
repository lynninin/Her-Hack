import test from 'node:test';
import assert from 'node:assert/strict';
import {mechanismFrames} from '../backend/rigidMechanism.js';
import {compileHybridPlan,plannerPrompt} from '../backend/hybridAnimation.js';
import {validateVisual} from '../frontend/animations/visualRenderer.js';
const origin=[400,100],link={id:'rod',parent:'root',length:210,angle:[0,70],label:'M, L'};
const get=(frame,id)=>frame.find(o=>o.id===id);
const end=o=>({x:o.position.x+o.dimensions.dx,y:o.position.y+o.dimensions.dy});
const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<1e-8;
test('fixed hinge, rigid link and attached mass stay connected at every frame',()=>{
 const frames=mechanismFrames({origin,links:[link,{id:'second',parent:'rod',length:90,angle:[0,-35]}],bodies:[{id:'mass',link:'second',fraction:1,mode:'attached',radius:12}],vectors:[{id:'force',anchor:'mass',dx:0,dy:50,label:'mg'}]});
 for(const frame of frames){
  const rod=get(frame,'rig_link_rod'),second=get(frame,'rig_link_second'),mass=get(frame,'rig_body_mass'),root=get(frame,'rig_joint_root');
  assert.deepEqual(rod.position,root.position);assert.ok(near(end(rod),second.position));assert.ok(near(end(second),mass.position));assert.deepEqual(mass.position,get(frame,'rig_vector_force').position);
  assert.ok(Math.abs(Math.hypot(rod.dimensions.dx,rod.dimensions.dy)-210)<1e-8);
 }
 assert.notDeepEqual(end(get(frames[0],'rig_link_rod')),end(get(frames.at(-1),'rig_link_rod')));
});
test('incoming point mass reaches the actual link and continues attached under rotation',()=>{
 const frames=mechanismFrames({origin,links:[{...link,angle:0}],bodies:[{id:'mass',link:'rod',mode:'approach',fraction:1,radius:12,from:[120,310]}]});
 const next=mechanismFrames({origin,links:[link],bodies:[{id:'mass',link:'rod',fraction:1,mode:'attached',radius:12}]});
 assert.ok(near(get(frames.at(-1),'rig_body_mass').position,get(next[0],'rig_body_mass').position));
 for(const f of next)assert.ok(near(get(f,'rig_body_mass').position,end(get(f,'rig_link_rod'))));
});
test('unknown parent or attachment and invalid angles are rejected',()=>{
 assert.throws(()=>mechanismFrames({origin,links:[{...link,parent:'invalid'}]}));
 assert.throws(()=>mechanismFrames({origin,links:[link],bodies:[{id:'mass',mode:'attached',link:'missing',radius:12}]}));
 assert.throws(()=>mechanismFrames({origin,links:[{...link,angle:'eval(t)'}]}));
});
test('quiz about pivoted rigid rod must use the connected model, and cannot move the pivot between steps',()=>{
 const input={conceptId:'rig',question:'Explain Angular Momentum in a short visual lesson.',context:'Question: A ball sticks to the end of a rod hinged at a fixed pivot. What happens to angular momentum?'};
 const raw={title:'Angular Momentum',description:'Compare impact and rotation',presentation:'storyboard',steps:[{description:'Approach the rod.',rig:{origin,links:[{...link,angle:0}],bodies:[{id:'mass',link:'rod',mode:'approach',radius:12,from:[120,310]}]}},{description:'The mass rotates with the rod.',rig:{origin,links:[link],bodies:[{id:'mass',link:'rod',mode:'attached',radius:12}]}},{description:'Angular momentum about the pivot is conserved during impact.',equations:['Lᵢ = L_f','m v L = Iω']}]};
 assert.match(plannerPrompt(input),/fixed hinge must never move/);
 const spec=compileHybridPlan(raw,input);validateVisual(spec);assert.equal(spec.steps[1].computedFrames.length,17);
 const detached=structuredClone(raw);detached.steps[1].rig.origin=[410,100];assert.throws(()=>compileHybridPlan(detached,input),/same pivot/);
 const manual=structuredClone(raw);delete manual.steps[1].rig;manual.steps[1].objects=[{id:'rod',type:'line',position:{x:410,y:120},dimensions:{dx:0,dy:200,strokeWidth:4},color:'#497957'}];assert.throws(()=>compileHybridPlan(manual,input),/connected mechanism/);
});
