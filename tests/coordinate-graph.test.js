import test from 'node:test';
import assert from 'node:assert/strict';
import {coordinateGraphFrames} from '../backend/coordinateGraph.js';
import {compileHybridPlan} from '../backend/hybridAnimation.js';
import {validateVisual} from '../frontend/animations/visualRenderer.js';
const graph={expression:'1/x',xMin:1,xMax:4,yMin:0,yMax:1.2};
const object=(frame,id)=>frame.find(o=>o.id===id);
test('computed integral area has a real baseline, curve, axes and increasing bound',()=>{
 const frames=coordinateGraphFrames({...graph,overlays:[{kind:'area',a:1,b:[1.1,4]}]});
 const start=object(frames[0],'graph_overlay_area_0'),end=object(frames[16],'graph_overlay_area_0');
 assert.ok(object(frames[0],'graph_x_axis'));assert.ok(object(frames[0],'graph_y_axis'));
 assert.ok(object(frames[0],'graph_curve_0'));
 assert.equal(end.dimensions.fillOpacity,.23);
 const pts=end.dimensions.points;assert.deepEqual(pts[0],pts.at(-1));
 assert.equal(pts[0].y,350);assert.equal(pts.at(-2).y,350);
 assert.ok(pts.at(-2).x>start.dimensions.points.at(-2).x);
});
test('secant ends and rectangle heights derive from the same function',()=>{
 const f=coordinateGraphFrames({...graph,overlays:[{kind:'rectangle',a:1,b:4,endpoint:'left'},{kind:'rectangle',a:1,b:4,endpoint:'right'},{kind:'secant',a:1,b:4}]})[0];
 const left=object(f,'graph_overlay_rectangle_0').dimensions.points[1];
 const right=object(f,'graph_overlay_rectangle_1').dimensions.points[1];
 assert.ok(left.y<right.y);
 const sec=object(f,'graph_overlay_secant_2');
 assert.equal(sec.position.y,left.y);
 assert.ok(Math.abs(sec.position.y+sec.dimensions.dy-right.y)<1e-9);
});
test('tangent sign changes from negative to zero to positive and follows the parabola',()=>{
 const frames=coordinateGraphFrames({expression:'x^2',xMin:-2,xMax:2,yMin:0,yMax:5,overlays:[{kind:'tangent',at:[-2,2]}]});
 const get=i=>object(frames[i],'graph_overlay_tangent_0').dimensions.dy;
 assert.ok(get(0)>0);assert.equal(get(8),0);assert.ok(get(16)<0);
});
test('unbounded areas, false tangent locations and invalid domains are rejected',()=>{
 assert.throws(()=>coordinateGraphFrames({...graph,overlays:[{kind:'area',a:0,b:4}]}));
 assert.throws(()=>coordinateGraphFrames({...graph,overlays:[{kind:'tangent',at:8}]}));
 assert.throws(()=>coordinateGraphFrames({...graph,expression:'alert(1)'}));
});
test('graph-only stages compile into a valid generated storyboard',()=>{
 const spec=compileHybridPlan({presentation:'storyboard',title:'Integral area',description:'Area under the curve',steps:[1.2,2,4].map(b=>({description:'Area up to '+b,graph:{...graph,overlays:[{kind:'area',a:1,b}]}}))},{question:'Explain Integral area in a short visual lesson.',conceptId:'area',context:'Question: Show area under 1/x.'});
 assert.equal(spec.steps.length,3);validateVisual(spec);assert.equal(spec.steps[2].computedFrames.length,17);
});
