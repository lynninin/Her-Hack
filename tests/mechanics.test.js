import test from 'node:test';
import assert from 'node:assert/strict';
import {mechanicsPlan,springState,collisionState} from '../frontend/animations/mechanics.js';
import {projectileState} from '../frontend/animations/kinematics.js';
import {curatedTemplate} from '../backend/templateAnimations.js';
import {generateAnimationLesson} from '../backend/gemini.js';
const cases=[
 ['Energy and Momentum','A block slides down a frictionless incline and collides elastically with a stationary block of equal mass on a horizontal surface. Which statement best describes the outcome of this collision?','collision'],
 ['Oscillations and Waves','A mass-spring system undergoes simple harmonic motion with amplitude A. If the amplitude is doubled while keeping the mass and spring constant unchanged, how does the total mechanical energy of the system change?','spring'],
 ['Projectile and Plane Motion','A projectile is launched from ground level with an initial velocity v0 at an angle θ above the horizontal. Ignoring air resistance, what is the acceleration of the projectile at the highest point of its trajectory?','projectile']
];
const payload=([topic,q])=>({conceptId:'test',question:'Explain '+topic+' in a short visual lesson.',context:'Question: '+q,engine:'hybrid'});
test('exact problem evidence selects the correct model even when the concept name is broad',()=>{
 for(const c of cases){const result=curatedTemplate(payload(c));assert.ok(result&&!result.fallback);assert.ok(result.steps.every(s=>s.panel.kind===c[2]));}
 assert.equal(mechanicsPlan({question:'Explain Energy',context:'Question: Two equal masses collide inelastically with a stationary target.'}),null);
 assert.equal(mechanicsPlan({question:'Explain Energy',context:'Question: Two equal masses collide elastically with a stationary target at an angle.'}),null);
});
test('spring energy stays conserved and doubles in amplitude but quadruples in energy',()=>{
 for(let i=0;i<=100;i++){const a=springState(i/100),b=springState(i/100,2);assert.ok(Math.abs(a.potential+a.kinetic-1)<1e-10);assert.ok(Math.abs(b.potential+b.kinetic-4)<1e-10);assert.equal(b.x,2*a.x);}
});
test('equal masses exchange velocities, momentum and energy stay constant',()=>{
 const before=collisionState(0,'approach'),after=collisionState(1,'depart');assert.deepEqual([before.first,before.second,after.first,after.second],[1,0,0,1]);assert.equal(before.p,after.p);assert.equal(before.K,after.K);
});
test('apex has zero vertical velocity, unchanged horizontal velocity',()=>{
 const d=mechanicsPlan(payload(cases[2])).steps[1].panel.data;
 const start=projectileState(d,0),end=projectileState(d,1),top=projectileState(d,start.vy/(9.81*end.end));
 assert.ok(Math.abs(top.vy)<1e-9);assert.equal(start.vx,top.vx);assert.equal(top.vx,end.vx);assert.ok(end.vy<0);
});
test('provider failure never replaces these exact questions with text',async t=>{
 const old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test';t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old});
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({error:{status:'UNAVAILABLE'}},{status:503})});
 for(const c of cases){const result=await generateAnimationLesson(payload(c));assert.equal(result.fallback,false);assert.ok(result.steps.every(s=>s.panel.kind===c[2]));}
 assert.equal(calls,3);
});
test('two-dimensional elastic collision uses perpendicular vectors, not a head-on model',()=>{
 const result=curatedTemplate({question:'Explain Momentum in a short visual lesson.',context:'Question: A moving ball collides elastically with a stationary ball of equal mass. What is the angle between their nonzero outgoing velocities?'});
 assert.ok(result.steps.every(s=>s.panel.kind==='scatter'));
});
