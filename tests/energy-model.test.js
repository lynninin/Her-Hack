import test from 'node:test';
import assert from 'node:assert/strict';
import {energyState,energyPlan,validEnergyData} from '../frontend/animations/energyModel.js';
import {validTeachingPlan} from '../frontend/animations/templateContract.js';
import {generateAnimationLesson} from '../backend/gemini.js';
const data={mass:2,height:2.5,speed:0,angle:30,phase:'descend'};
test('potential and kinetic energy exchange continuously and share a fixed total',()=>{
 const start=energyState(data,0),end=energyState(data,1);
 assert.equal(start.kinetic,0);assert.ok(end.potential<1e-8);
 assert.ok(Math.abs(end.v-Math.sqrt(2*9.81*2.5))<1e-8);
 for(let i=0;i<=100;i++){const s=energyState(data,i/100);assert.ok(Math.abs(s.potential+s.kinetic-s.total)<1e-8);assert.ok(s.position>=0&&s.position<=1)}
 assert.ok(energyState(data,.7).kinetic>energyState(data,.3).kinetic);
});
test('energy plan is a physical simulation, labels assumptions and does not model springs as slides',async()=>{
 const input={question:'Explain Conservation of Mechanical Energy in a short visual lesson.',conceptId:'energy',context:'Question: How do potential and kinetic energy change?'};
 const plan=energyPlan(input);assert.ok(validTeachingPlan(plan));assert.match(plan.description,/Illustrative/);
 assert.equal(energyPlan({...input,context:'Question: A spring compresses.'}),null);
 const result=await generateAnimationLesson({...input,engine:'v3'});
 assert.equal(result.steps[1].panel.kind,'energy');assert.equal(result.steps[1].panel.data.phase,'descend');
 assert.equal(validEnergyData({...data,mass:-1}),false);
 assert.equal(validEnergyData({...data,kinetic:99}),false);
});
