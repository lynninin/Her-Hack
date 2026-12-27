import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {conciseCaption} from '../frontend/animations/conciseCaption.js';
import {plannerPrompt} from '../backend/hybridAnimation.js';
test('captions remain concise across all topics',()=>{
 assert.equal(conciseCaption('Gravity acts down.'),'Gravity acts down.');
 assert.equal(conciseCaption('Gravity acts down. '+'Long text '.repeat(30)),'Gravity acts down.');
 assert.ok(conciseCaption('Words '.repeat(100)).length<=120);
 assert.match(plannerPrompt({question:'Explain any topic',context:''}),/at most 16 words/);
});
test('failed generation keeps the cinema and never dumps the quiz into a long article',()=>{
 const script=readFileSync('frontend/animations/animation.js','utf8');
 const fallback=script.slice(script.indexOf('function showReviewNotes'),script.indexOf('function chooseLesson'));
 assert.doesNotMatch(fallback,/m\.prompt|m\.explanation|append\('p'/);
 assert.match(fallback,/Visual unavailable\. Try again/);
 assert.doesNotMatch(script,/All questions in this concept/);
 assert.match(script,/selectQuestionForReview\(battle,select.value,preferred\)/);
});
