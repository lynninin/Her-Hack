import test from 'node:test';
import assert from 'node:assert/strict';
import {projectileState,pendulumState,waveState,kinematicsPlan} from '../frontend/animations/kinematics.js';
import {validPanel,validTeachingPlan} from '../frontend/animations/templateContract.js';
import {evidencePlan} from '../frontend/animations/offlineReview.js';
import {requestReviewAnimation} from '../frontend/animations/reviewAnimation.js';
import {curatedTemplate} from '../backend/templateAnimations.js';
const input=(title,context='')=>({question:'Explain '+title+' in a short visual lesson.',conceptId:'motion',context});
test('projectile and pendulum use computed coordinates and real periods; wave moves while a fixed point oscillates',()=>{
 const d={speed:12,angle:45,height:0};
 const start=projectileState(d,0),apex=projectileState(d,.5),end=projectileState(d,1);
 assert.equal(start.x,0);assert.ok(Math.abs(apex.vy)<1e-9);assert.ok(end.y<1e-9);assert.ok(Math.abs(end.x-144/9.81)<1e-9);
 const p={length:1,amplitude:15};assert.ok(Math.abs(pendulumState(p,.25).theta)<1e-9);
 assert.ok(pendulumState(p,.5).theta<0);assert.ok(Math.abs(pendulumState(p,1).theta-pendulumState(p,0).theta)<1e-9);
 const w={amplitude:.5,wavelength:2,frequency:1};assert.equal(waveState(w,0,.25).y,-.5);assert.equal(waveState(w,0,.25).speed,2);
 for(const title of ['Projectile motion','Simple pendulum','Travelling wave']){const p=kinematicsPlan(input(title));assert.ok(validTeachingPlan(p));assert.ok(curatedTemplate(input(title)).steps.every(s=>validPanel(s.panel)));}
 const actual=kinematicsPlan(input('Projectile motion','Question: A projectile launched from level ground at 20 m/s at 30 degrees.'));
 assert.equal(actual.steps[0].panel.data.speed,20);assert.equal(actual.steps[0].panel.data.angle,30);
});
test('semantic flow supports arbitrary topic with safe labeled edges but rejects arbitrary geometry and invalid endpoints',()=>{
 const p={kind:'flow',heading:'Cell transport',items:[{label:'Process',value:'Osmosis'}],data:{nodes:[{label:'Water'},{label:'Membrane'},{label:'High solute'}],links:[{from:0,to:1,label:'passes through'},{from:1,to:2,label:'net movement'}]}};
 assert.equal(validPanel(p),true);
 assert.equal(validPanel({...p,data:{...p.data,links:[{from:0,to:4,label:'invalid'}]}}),false);
 assert.equal(validPanel({...p,data:{...p.data,nodes:[{label:'Water',x:300},{label:'Membrane'}]}}),false);
 assert.equal(validPanel({kind:'bars',heading:'Compare energy',items:[{label:'Energy',value:'J'}],data:{unit:'J',values:[{label:'Kinetic',amount:5},{label:'Potential',amount:10}]}}),true);
});
test('fallback source-based review is labelled honestly and is usable on network outage',async t=>{
 const context='Question: What produces ATP?\nI answered: Nucleus\nCorrect: Cellular respiration';
 const p=evidencePlan(input('ATP',context));
 assert.ok(p.steps.every(s=>s.panel.kind==='flow'));assert.match(p.description,/Source-based/);assert.match(p.steps[1].description,/Cellular respiration/);
 t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')});
 const result=await requestReviewAnimation({id:'atp',title:'ATP synthesis',summary:'ATP stores usable energy.',mistakes:[{prompt:'What produces ATP?',selected:'Nucleus',expected:'Cellular respiration'}]});
 assert.equal(result.fallback,true);assert.ok(result.steps.every(s=>s.panel.kind==='flow'));
});
test('salvages extra provider metadata and invalid geometry without rendering it',async()=>{
 const {normalizeTeachingPlan}=await import('../backend/templateAnimations.js');
 const raw={description:'Cellular process',steps:[1,2,3].map(n=>({description:'Explain state '+n,panel:{kind:'flow',heading:'Stage '+n,items:[{label:'Stage',value:String(n)}],debug:'ignored',data:{nodes:[{label:'Cell',x:500},{label:'Membrane'}],links:[{from:0,to:1,label:'transport'}],x:88}}}))};
 const clean=normalizeTeachingPlan(raw);assert.ok(validTeachingPlan(clean));assert.ok(clean.steps.every(s=>s.panel.kind==='flow'));assert.equal(clean.steps[0].panel.data.x,undefined);assert.equal(clean.steps[0].panel.data.nodes[0].x,undefined);
 raw.steps[0].panel.data.links[0].to=99;assert.equal(normalizeTeachingPlan(raw).steps[0].panel.kind,'guided');
});
