import test from 'node:test';
import assert from 'node:assert/strict';
import { saveBattle, getBattle, getLatestBattle, summarize, getQuizHistory, getHistoricalBattle, clearBattle } from '../frontend/shared/learning.js';
import { getSubjects, recordStudyResults, markAnimationReviewed } from '../frontend/forest/database.js';
import { sampleQuiz } from '../frontend/games/sampleQuiz.js';
test('partial Battle scores persist across screens, and animation review does not manufacture mastery', () => {
  const storage = new Map();
  globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v) };
  assert.deepEqual(getSubjects(), []);
  const answers = {'sample-1': 1, 'sample-2': 1};
  assert.equal(saveBattle(sampleQuiz, answers, 'playing'), true);
  recordStudyResults(sampleQuiz, answers);
  assert.deepEqual(getBattle().answers, answers);
  const summary = summarize(getLatestBattle().quiz, getLatestBattle().answers);
  assert.equal(summary.accuracy, 50);
  assert.equal(summary.weak[0].id, 'linked-list-insertion');
  let concepts = getSubjects().flatMap(s=>s.concepts);
  assert.equal(concepts[0].mastered, false);
  assert.equal(concepts[1].mastered, true);
  assert.equal(concepts[2].mastered, null);
  assert.equal(markAnimationReviewed(sampleQuiz.subject,'linked-list-insertion'),true);
  concepts = getSubjects().flatMap(s=>s.concepts);
  assert.equal(concepts[0].animationReviewed, true);
  assert.equal(concepts[0].mastered, false);
  saveBattle(sampleQuiz, {}, 'ready');
  assert.deepEqual(getLatestBattle().answers, answers);
  recordStudyResults(sampleQuiz, {'sample-1': 0});
  assert.equal(getSubjects().flatMap(s=>s.concepts)[0].mastered, true);
  assert.equal(getSubjects().flatMap(s=>s.concepts)[0].animationReviewed, true);
});

test('bundled review can create a seed without a Battle, then retain review when taking the quiz', () => {
  const storage = new Map();
  globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v) };
  const concept = sampleQuiz.concepts[1];
  assert.equal(markAnimationReviewed(sampleQuiz.subject, concept.id, concept), true);
  const stored = getSubjects().flatMap(s=>s.concepts)[0];
  assert.equal(stored.animationReviewed, true);
  assert.equal(stored.mastered, null);
  recordStudyResults(sampleQuiz, {'sample-2': 0});
  const updated = getSubjects().flatMap(s=>s.concepts).find(c=>c.sourceId===concept.id);
  assert.equal(updated.animationReviewed,true);
  assert.equal(updated.mastered,false);
  assert.equal(getSubjects().flatMap(s=>s.concepts).filter(c=>c.sourceId===concept.id).length,1);
});

test('multiple attempts persist independently, retries do not overwrite scores, and clear preserves history', () => {
  const storage = new Map();
  globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v) };
  saveBattle(sampleQuiz, {}, 'ready');
  saveBattle(sampleQuiz, {'sample-1':1}, 'playing');
  saveBattle(sampleQuiz, {'sample-1':1,'sample-2':1,'sample-3':2}, 'finished');
  const firstId = getBattle().attemptId;
  saveBattle(sampleQuiz, {'sample-1':1,'sample-2':1,'sample-3':2}, 'finished');
  assert.equal(getQuizHistory().length,1);
  saveBattle(sampleQuiz, {}, 'ready');
  saveBattle(sampleQuiz, {'sample-1':0,'sample-2':1,'sample-3':2}, 'finished');
  assert.equal(getQuizHistory().length,2);
  assert.notEqual(getBattle().attemptId,firstId);
  assert.equal(summarize(getHistoricalBattle(firstId).quiz,getHistoricalBattle(firstId).answers).accuracy,67);
  clearBattle(); assert.equal(getBattle(),null); assert.equal(getQuizHistory().length,2);
  assert.equal(getLatestBattle().answers['sample-1'],0);
});

test('V1 migration preserves latest quiz, splits sample islands, and keeps review marks', () => {
  const storage = new Map();
  globalThis.localStorage = { getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v) };
  const old = {quiz:sampleQuiz,answers:{'sample-1':1},phase:'finished'};
  storage.set('knowledge-forest:learning-v1',JSON.stringify({active:old,latest:old}));
  storage.set('knowledge-forest:subjects',JSON.stringify([{id:'sample practice',name:'Sample practice',concepts:[
    {sourceId:'linked-list-insertion',name:'Linked list insertion',answered:1,correct:0,mastered:false,accuracy:0,animationReviewed:true},
    {sourceId:'balanced-forces',name:'Balanced forces',answered:0,correct:0,mastered:null,accuracy:null}
  ]}]));
  assert.equal(getQuizHistory().length,1);
  const id = getBattle().attemptId; assert.equal(getQuizHistory()[0].attemptId,id);
  assert.equal(getQuizHistory()[0].updatedAt,null);
  assert.deepEqual(getSubjects().map(s=>s.name),['Computer Science','Physics']);
  assert.equal(getSubjects()[0].concepts[0].animationReviewed,true);
});

test('same subject and normalized concept title merge but unrelated reused source IDs do not', () => {
  const storage = new Map();
  globalThis.localStorage = {getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
  const quiz = (subject,id,title)=>({subject,concepts:[{id,title}],questions:[{id:'q',conceptId:id,options:['a','b'],correctIndex:0}]});
  recordStudyResults(quiz('Physics','1',' Net Force '),{q:1});
  markAnimationReviewed('Physics','1',{title:'Net Force'});
  recordStudyResults(quiz(' physics ','2','net force'),{q:0});
  recordStudyResults(quiz('Physics','1','Energy'),{q:1});
  recordStudyResults(quiz('Mathematics','1','Net Force'),{q:0});
  const subjects = getSubjects();
  assert.equal(subjects.length,2);
  assert.equal(subjects[0].concepts.length,2);
  assert.equal(subjects[0].concepts[0].mastered,true);
  assert.equal(subjects[0].concepts[0].animationReviewed,true);
  assert.equal(subjects[0].concepts[1].mastered,false);
});
