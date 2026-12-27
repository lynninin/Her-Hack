import test from 'node:test';
import assert from 'node:assert/strict';
import {isExplanationLabel,layoutLabels,labelsIntersect,worldAnchor,geometryIntersects} from '../frontend/animations/labelLayout.js';

function verify(placed) {
  for(const [i,p] of placed.entries()) {
    assert.ok(p.x-p.width/2>=9.999 && p.x+p.width/2<=790.001, p.id+' x');
    assert.ok(p.y-p.height/2>=9.999 && p.y+p.height/2<=440.001, p.id+' y');
    for(const q of placed.slice(i+1))assert.equal(labelsIntersect(p,q),false,p.id+' overlaps '+q.id);
  }
}
test('reported long mistake caption moves below the picture, leaving x = 6 ft unobscured',()=>{
  const text='Mistake: Using ratios directly instead of calculus!';
  const dimension={id:'dimension',text:'x = 6 ft',x:200,y:400,width:106,height:38,priority:1};
  const note={id:'note',text,x:350,y:425,width:660,height:38,caption:isExplanationLabel(text)};
  assert.equal(note.caption,true);
  assert.equal(isExplanationLabel(dimension.text),false);
  const result=layoutLabels([note,dimension]);
  assert.deepEqual(result.placed.map(p=>[p.id,p.x,p.y]),[['dimension',200,400]]);
  assert.deepEqual(result.overflow.map(p=>p.text),[text]);
  verify(result.placed);
});
test('coincident, adjacent and boundary labels are all visible without stacking',()=>{
  const entries=[
    {id:'node',x:100,y:90,width:130,height:40,priority:3},
    {id:'near',x:100,y:90,width:160,height:46},
    {id:'bottom',x:100,y:446,width:230,height:54},
    {id:'edge',x:795,y:6,width:170,height:32},
    {id:'extra',x:108,y:90,width:225,height:32},
  ];
  const r=layoutLabels(entries);
  assert.equal(r.placed.length,entries.length);
  assert.equal(r.overflow.length,0);
  assert.equal(r.placed[0].x,100);
  assert.equal(r.placed[0].y,90);
  assert.deepEqual(r,layoutLabels([...entries].reverse()));
  verify(r.placed);
});
test('dense scene uses separate notes rather than overlap, clip, or lose text',()=>{
  const labels=Array.from({length:60},(_,i)=>({id:'id'+i,text:'label '+i,x:400,y:225,width:200,height:52}));
  const r=layoutLabels(labels);
  assert.ok(r.overflow.length>0);
  assert.equal(r.placed.length+r.overflow.length,labels.length);
  assert.equal(new Set([...r.placed,...r.overflow].map(p=>p.id)).size,labels.length);
  verify(r.placed);
});
test('arrow labels retain their world anchor when rotated',()=>{
  const p=worldAnchor(100,200,30,-10,90);
  assert.ok(Math.abs(p.x-110)<1e-6 && Math.abs(p.y-230)<1e-6);
});
test('whichever frame the animation is in, interpolated label collisions are resolved',()=>{
  for(let i=0;i<=20;i++){
    const t=i/20;
    const r=layoutLabels([{id:'a',x:160+480*t,y:210,width:125,height:35,priority:2},
      {id:'b',x:640-480*t,y:210,width:140,height:40,priority:1}]);
    verify(r.placed);
    assert.equal(r.placed.length,2);
  }
});

test('reported two masses and angle: external labels never cover a body or angle stroke',()=>{
 const obstacles=[
  {id:'m1',kind:'circle',x:545,y:60,radius:27},
  {id:'m2',kind:'circle',x:545,y:390,radius:27},
  {id:'rod',kind:'segments',points:[{x:545,y:60},{x:460,y:225},{x:545,y:390}],stroke:4},
  {id:'angle',kind:'segments',points:[{x:520,y:225},{x:520,y:187},{x:491,y:187}],stroke:3}
 ];
 const labels=[
  {id:'m1',x:545,y:60,width:27,height:30,fitsShape:true,priority:3},
  {id:'m2',x:545,y:390,width:64,height:52,priority:2},
  {id:'angleText',x:505,y:192,width:60,height:48}
 ];
 const r=layoutLabels(labels,{obstacles});
 assert.equal(r.placed.length,3);verify(r.placed);
 for(const p of r.placed)for(const o of obstacles){
   if(p.fitsShape&&p.id===o.id&&p.x===p.anchorX&&p.y===p.anchorY)continue;
   assert.equal(geometryIntersects(p,o),false,p.id+' covers '+o.id);
 }
 assert.notEqual(r.placed.find(p=>p.id==='m2').y+','+r.placed.find(p=>p.id==='m2').x,'390,545');
});
test('avoid geometry while bodies move during every animation frame',()=>{
 for(let i=0;i<=10;i++){
  const x=200+i*40,obstacles=[{id:'body',kind:'circle',x,y:225,radius:40},{id:'curve',kind:'segments',points:[{x:100,y:100},{x:400,y:225},{x:700,y:100}],stroke:4}];
  const r=layoutLabels([{id:'free',x,y:225,width:90,height:40}],{obstacles});
  assert.equal(r.placed.length,1);
  assert.ok(obstacles.every(o=>!geometryIntersects(r.placed[0],o)));
 }
});
test('label leaders start beyond the body and avoid unrelated geometry',async()=>{
 const {leaderSegment}=await import('../frontend/animations/labelLayout.js');
 const p={id:'m1',anchorX:100,anchorY:100,x:210,y:100,width:48,height:30};
 const body={id:'m1',kind:'circle',x:100,y:100,radius:25};
 const route=leaderSegment(p,[body]);assert.ok(route);assert.ok(route.start.x>125);assert.equal(route.end.x,186);
 assert.equal(leaderSegment(p,[body,{id:'other',kind:'circle',x:150,y:100,radius:12}]),null);
 assert.equal(leaderSegment(p,[body],[{id:'other',x:150,y:100,width:20,height:20}]),null);
});
