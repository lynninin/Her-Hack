import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewPayload} from '../frontend/animations/reviewAnimation.js';
test('cinema screen exists before a lesson and selectors use a single concept dropdown',()=>{
 const html=readFileSync('frontend/animations/animation.html','utf8');
 const js=readFileSync('frontend/animations/animation.js','utf8');
 assert.match(html,/id="lesson-panel" aria-label="Cinema screen"/);
 assert.ok(html.indexOf('id="lesson-svg"')<html.indexOf('id="lesson-content" hidden'));
 assert.match(js,/select\.id = 'concept-select'/);
 assert.match(js,/group\('To review',result.weak\)/);
 assert.match(js,/group\('Other concepts',other\)/);
 assert.doesNotMatch(js,/lesson-panel'\)\.hidden = true/);
});
test('reviewing a correct concept does not imply an incorrect answer',()=>{
 const payload=reviewPayload({id:'one',title:'Vectors',summary:'Direction and magnitude',mistakes:[]});
 assert.match(payload.question,/short visual lesson\.$/);
 assert.doesNotMatch(payload.question,/mistakes/);
 assert.equal(payload.context,'Direction and magnitude');
});
