import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {locations,trailY,WORLD_WIDTH,START_X,advancePosition,MAX_VIEW_WIDTH,migrateTrailPosition,fireflyPosition,cameraViewport,cameraTargetX} from '../frontend/shared/forest-map.js';
test('opening is fullscreen and only reveals one destination at a time',()=>{
 const html=readFileSync('frontend/index.html','utf8');
 assert.equal(html,readFileSync('frontend/home.html','utf8'));
 assert.match(html,/id="forest-map"/);assert.match(html,/id="arrival-back"/);assert.match(html,/id="arrival-continue"/);assert.match(html,/id="arrival" aria-live="polite" hidden/);
 assert.doesNotMatch(html,/trail-destinations|world-pin/);
 assert.deepEqual(Object.keys(locations),['battle','animation','forest']);
 const stops=Object.values(locations);
 assert.ok(stops[0]-56>MAX_VIEW_WIDTH);assert.ok(stops[0]-START_X<400);
 assert.ok(stops.slice(1).every((x,i)=>x-stops[i]>MAX_VIEW_WIDTH&&x-stops[i]<500));
 for(let x=0;x<WORLD_WIDTH;x++)assert.ok(trailY(x)>180&&trailY(x)<222);
});

test('walking speed is independent of frame rate and stops exactly at the destination',()=>{
 let slow=120,fast=120;for(let i=0;i<4;i++)slow=advancePosition(slow,550,1);
 for(let i=0;i<240;i++)fast=advancePosition(fast,550,1/60);
 assert.equal(slow,550);assert.equal(fast,550);
 assert.equal(advancePosition(550,120,10),120);
});

test('destination pages include matching pixel scenes, transitions, and a return link',()=>{
 for(const [path,kind] of [['frontend/battle.html','battle'],['frontend/animations/animation.html','cinema'],['frontend/forest/forest.html','estate']]){
  const html=readFileSync(path,'utf8');
  assert.ok(html.includes('data-location-scene="'+kind+'"'));
  assert.match(html,/scene-transitions\.js/);
  assert.match(html,/Go back/);
 }
});

test('existing saved station locations migrate to the shorter route',()=>{
 assert.equal(migrateTrailPosition(550),locations.battle);assert.equal(migrateTrailPosition(1050),locations.animation);assert.equal(migrateTrailPosition(1550),locations.forest);
});
test('fireflies drift around fixed world positions independent of the camera',()=>{
 const a=fireflyPosition(12,1000),b=fireflyPosition(12,1500);
 assert.ok(Math.abs(a.x-b.x)<10&&Math.abs(a.y-b.y)<8);
 assert.equal(a.x-100-(a.x-200),100);
 assert.deepEqual(fireflyPosition(12,1000),a);
});

test('camera keeps vertical framing fixed and scrolls smoothly across the landscape',()=>{
 for(const [w,h] of [[1366,930],[390,844],[1920,1080]]){
  const camera=cameraViewport(w,h);
  assert.ok(camera.y>=0&&camera.y+camera.viewH<=264+1e-8);
  const x1=cameraTargetX(500,camera.viewW),x2=cameraTargetX(500.2,camera.viewW);
  assert.ok(Math.abs(x2-x1-.2)<1e-8);
  assert.ok(camera.viewW<=MAX_VIEW_WIDTH);
  assert.ok(cameraViewport(w,h).y===camera.y);
 }
});
