import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { locations, trailY } from '../frontend/shared/forest-map.js';
test('home entry points share a single landscape and all three accessible destinations', () => {
  const entry = readFileSync('frontend/index.html','utf8');
  assert.equal(entry,readFileSync('frontend/home.html','utf8'));
  assert.match(entry,/id="forest-map"/);
  for (const [key,href] of Object.entries({battle:'battle.html',animation:'animations/animation.html',forest:'forest/forest.html'})) {
    assert.ok(entry.includes('href="'+href+'" data-destination="'+key+'"'));
    assert.ok(entry.includes('id="'+key+'-progress"'));
  }
  assert.deepEqual(Object.keys(locations),['battle','animation','forest']);
  for(let x=0;x<600;x++) assert.ok(trailY(x)>180&&trailY(x)<222);
});
