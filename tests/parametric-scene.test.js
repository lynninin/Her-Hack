import test from 'node:test';
import assert from 'node:assert/strict';
import {expandParametricStep} from '../backend/parametricScene.js';
import {compileHybridPlan} from '../backend/hybridAnimation.js';
import {validateVisual} from '../frontend/animations/visualRenderer.js';
import {fitLessonToCanvas} from '../frontend/animations/sceneLayout.js';
const entity={id:'object',type:'circle',position:{x:100,y:210},dimensions:{radius:12},color:'#497957',motion:{x:'100+400*t',y:'210-180*t*(1-t)'}};
const curve={id:'wave',type:'polyline',position:{x:100,y:210},dimensions:{strokeWidth:3},color:'#345f43',curve:{from:0,to:6.283185,x:'70*x',y:'-45*sin(x-2*pi*t)'}};
test('arbitrary question-specific trajectories are computed throughout the stage',()=>{
 const s=expandParametricStep({description:'Moving body',objects:[entity]});
 assert.equal(s.computedFrames.length,17);
 assert.equal(s.computedFrames[8][0].position.x,300);
 assert.equal(s.computedFrames[8][0].position.y,165);
 assert.equal(s.computedFrames.at(-1)[0].position.x,500);
});
test('dynamic parametric curves update without hardcoded subject templates',()=>{
 const s=expandParametricStep({objects:[curve]});
 assert.equal(s.computedFrames[0][0].dimensions.points.length,65);
 assert.ok(Math.abs(s.computedFrames[4][0].dimensions.points[0].y-45)<1e-6);
 assert.ok(Math.abs(s.computedFrames[8][0].dimensions.points[0].y)<1e-6);
});
test('invalid math, executable expressions and poles are rejected',()=>{
 for(const x of ['eval(t)','1/(t-0.5)','5000*t','window.alert(1)']){
  assert.throws(()=>expandParametricStep({objects:[{...entity,motion:{x}}]}));
 }
 assert.throws(()=>expandParametricStep({objects:[{...curve,curve:{from:-1,to:1,x:'100*x',y:'1/x'}}]}));
});
test('computed storyboard compiles, remains valid, and fits all moving objects in view',()=>{
 const steps=['Start','Move','Finish'].map((description,i)=>({description,duration:3500,objects:[{...entity,motion:{x:'100+'+(400+i*50)+'*t',y:'210'}},curve]}));
 const spec=compileHybridPlan({presentation:'storyboard',title:'Motion',description:'Motion',steps},{question:'Explain Motion in a short visual lesson.',conceptId:'motion',context:'Question: How does the object move?'});
 assert.equal(spec.steps[0].computedFrames.length,17);assert.equal(validateVisual(spec),spec);
 assert.equal(fitLessonToCanvas(spec).steps[2].computedFrames.length,17);
 const corrupt=structuredClone(spec);corrupt.steps[0].computedFrames[1][0].id='invalid';
 assert.throws(()=>validateVisual(corrupt),/computed object IDs/);
});
