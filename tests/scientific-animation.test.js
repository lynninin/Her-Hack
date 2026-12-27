import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleFunction,vectorResult,motionState} from '../frontend/animations/diagramMath.js';
import {validPanel} from '../frontend/animations/templateContract.js';
import {curatedTemplate,checkDiagramGrounding} from '../backend/templateAnimations.js';
test('sampled functions follow mathematical inputs and preserve discontinuities',()=>{
 const g=sampleFunction('x² - 2',-3,3);assert.ok(g);const all=g.segments.flat();
 assert.equal(all[0].x,-3);assert.equal(all[0].y,7);assert.ok(all.some(p=>p.x===0&&p.y===-2));
 const pole=sampleFunction('1/x',-3,3);assert.ok(pole.segments.length>=2);assert.ok(pole.segments.every(s=>s.every(p=>p.x<0)||s.every(p=>p.x>0)));
 assert.ok(sampleFunction('sin(x)',-Math.PI,Math.PI));assert.equal(sampleFunction('alert(1)',-1,1),null);
 assert.equal(sampleFunction('x',2,1),null);
});
test('matrix endpoints and force motion match the mathematical quantities',()=>{
 assert.deepEqual(vectorResult([2,0,0,1],[3,4]),[6,4]);
 assert.deepEqual(vectorResult([0,-1,1,0],[3,4]),[-4,3]);
 assert.equal(vectorResult([1,2],[3,4]),null);
 const d={left:5,right:5,mass:2,velocity:1,duration:2};
 assert.deepEqual(motionState(d,1),{t:2,a:0,x:2,v:1});
 assert.equal(motionState({...d,velocity:0},1).x,0);
 assert.deepEqual(motionState({...d,right:8},1),{t:2,a:1.5,x:5,v:4});
 assert.equal(motionState({...d,right:2,velocity:0},1).x,-3);
});
test('templates use numeric data with validated limits; no arbitrary visual positions',()=>{
 const p={kind:'motion',heading:'Example',items:[{label:'Mass',value:'2 kg'}],data:{left:5,right:8,mass:2,velocity:1,duration:2}};
 assert.equal(validPanel(p),true);assert.equal(validPanel({...p,data:{...p.data,mass:0}}),false);assert.equal(validPanel({...p,data:{...p.data,x:500}}),false);
 const f=curatedTemplate({question:'Explain Balanced forces in a short visual lesson.',conceptId:'force'});
 assert.equal(f.steps.length,3);assert.ok(f.steps.every(s=>s.panel.kind==='motion'));
 const graph=curatedTemplate({question:'Plot f(x) = x² − 2 on [-3,3].',conceptId:'graph'});
 assert.ok(graph.steps.every(s=>s.panel.kind==='plot'));assert.equal(graph.steps[0].panel.data.xMin,-3);
 const m=curatedTemplate({question:'Explain Matrix transformation in a short visual lesson.',conceptId:'matrix',context:'Question: What does the matrix [[2,0],[0,1]] do to the vector (3,4)?\nI answered: (3,8)\nCorrect: (6,4)'});
 assert.equal(m.steps[2].panel.kind,'vector');assert.deepEqual(vectorResult(m.steps[2].panel.data.matrix,m.steps[2].panel.data.vector),[6,4]);
});
test('unrelated model curve is not presented as the original quiz graph',()=>{
 const plan={steps:[{panel:{kind:'plot',heading:'Graph',items:[{label:'Function',value:'x³'}],data:{expression:'x^3',xMin:-3,xMax:3}}}]};
 assert.equal(checkDiagramGrounding({question:'Explain functions',context:'Question: Plot f(x) = x² on [-3,3].'},plan).steps[0].panel.kind,'guided');
});

test('rolling race remains available for explicit demo engine',async()=>{
 const {rollingPlan}=await import('../frontend/animations/rollingLesson.js');
 const {rollingState}=await import('../frontend/animations/diagramMath.js');
 const {generateAnimationLesson}=await import('../backend/gemini.js');
 const concept={id:'rotation',title:'Rotational Kinetic Energy and Rolling Motion',summary:'Compare the distribution of energy.',mistakes:[{prompt:'A solid disk and a thin hoop roll without slipping down the same incline. Which reaches the bottom first?',selected:'Both reach the bottom at the same time because mass and radius cancel out in energy equations.',expected:'The solid disk reaches the bottom first because a smaller fraction of its total kinetic energy is rotational.'}]};
 const {reviewPayload}=await import('../frontend/animations/reviewAnimation.js');
 const client=rollingPlan(reviewPayload(concept));
 assert.deepEqual(client.steps.map(s=>s.panel.kind),['rolling','rolling','rolling']);
 const data=client.steps[1].panel.data,fast=rollingState(data,'disk',1),slow=rollingState(data,'hoop',1);
 assert.ok(fast.finish<slow.finish);assert.ok(Math.abs(fast.x-data.length)<1e-9);assert.ok(Math.abs(slow.x-data.length)<1e-9);
 const midpoint=.5;assert.ok(rollingState(data,'disk',midpoint).x>rollingState(data,'hoop',midpoint).x);
 const server=await generateAnimationLesson({...reviewPayload(concept),engine:'v3'});
 assert.equal(server.fallback,false);assert.ok(server.steps.every(s=>s.panel.kind==='rolling'));
 assert.equal(validPanel({...server.steps[1].panel,data:{...data,first:'made-up'}}),false);
});

test('a given function followed by a comma is extracted without the question prose',()=>{
 const plan={steps:[{panel:{kind:'plot',heading:'Graph',items:[{label:'Function',value:'x²'}],data:{expression:'x^2',xMin:-2,xMax:2}}}]};
 assert.equal(checkDiagramGrounding({question:'Explain derivatives',context:'Question: For f(x)=x^2, how does its slope change?'},plan).steps[0].panel.kind,'plot');
});

test('the independent review can evaluate a derived function rather than losing the curve',()=>{
 const plan={steps:[{panel:{kind:'plot',heading:'Derivative',items:[{label:'Slope',value:'2x'}],data:{expression:'2*x',xMin:-2,xMax:2}}}]};
 assert.equal(checkDiagramGrounding({question:'Explain derivatives',context:'Question: For f(x)=x^2, how does its slope change?'},plan,{reviewDerivedCurves:true}).steps[0].panel.kind,'plot');
});
