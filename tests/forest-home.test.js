import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {locations,trailY,WORLD_WIDTH,START_X,advancePosition} from '../frontend/shared/forest-map.js';
test('opening is fullscreen and only reveals one destination at a time',()=>{
 const html=readFileSync('frontend/index.html','utf8');
 assert.equal(html,readFileSync('frontend/home.html','utf8'));
 assert.match(html,/id="forest-map"/);assert.match(html,/id="arrival" aria-live="polite" hidden/);
 assert.doesNotMatch(html,/trail-destinations|world-pin/);
 assert.deepEqual(Object.keys(locations),['battle','animation','forest']);
 const stops=Object.values(locations);
 assert.ok(stops[0]>460);assert.ok(stops[0]-START_X>400);
 assert.ok(stops.slice(1).every((x,i)=>x-stops[i]>460));
 for(let x=0;x<WORLD_WIDTH;x++)assert.ok(trailY(x)>180&&trailY(x)<222);
});

test('walking speed is independent of frame rate and stops exactly at the destination',()=>{
 let slow=120,fast=120;for(let i=0;i<4;i++)slow=advancePosition(slow,550,1);
 for(let i=0;i<240;i++)fast=advancePosition(fast,550,1/60);
 assert.equal(slow,550);assert.equal(fast,550);
 assert.equal(advancePosition(550,120,10),120);
});
