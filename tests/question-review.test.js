import test from 'node:test';
import assert from 'node:assert/strict';
import {questionsForConcept,descriptorForQuestion,questionReviewed,saveQuestionReview,selectQuestionForReview} from '../frontend/animations/questionReview.js';
import {reviewPayload} from '../frontend/animations/reviewAnimation.js';
const concept={id:'a',title:'Energy',summary:'Mechanical energy',mistakes:[{prompt:'Other question',selected:'bad',expected:'good'}]};
const battle={attemptId:'attempt',answers:{q1:0,q2:1},quiz:{questions:[
 {id:'q1',conceptId:'a',prompt:'First question',options:['A','B'],correctIndex:1,explanation:'First explanation'},
 {id:'q2',conceptId:'a',prompt:'Second question',options:['X','Y'],correctIndex:1,explanation:'Second explanation'},
 {id:'q3',conceptId:'b',prompt:'Other concept',options:['A','B'],correctIndex:1}
]}};
test('each question can independently provide all exact evidence, including correct answers',()=>{
 const qs=questionsForConcept(battle,concept.id);assert.equal(qs.length,2);
 const first=reviewPayload(descriptorForQuestion(concept,battle,qs[0]));
 const second=reviewPayload(descriptorForQuestion(concept,battle,qs[1]));
 assert.match(first.context,/Question: First question\nI answered: A\nCorrect: B/);
 assert.match(second.context,/Question: Second question\nI answered: Y\nCorrect: Y/);
 assert.doesNotMatch(first.context,/Second question|Other question/);
 assert.doesNotMatch(second.context,/First question|Other question/);
 assert.notDeepEqual(first,second);
});
test('question completion remains isolated by question and attempt',t=>{
 const map=new Map(),old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)}});
 t.after(()=>old?Object.defineProperty(globalThis,'localStorage',old):delete globalThis.localStorage);
 assert.equal(saveQuestionReview('attempt','q1'),true);
 assert.equal(questionReviewed('attempt','q1'),true);
 assert.equal(questionReviewed('attempt','q2'),false);
 assert.equal(questionReviewed('another','q1'),false);
});

test('prefetch and default cinema selection request exactly the same question',()=>{
 const selected=selectQuestionForReview(battle,'a');
 assert.equal(selected.id,'q1');
 assert.equal(selectQuestionForReview(battle,'a','q2').id,'q2');
 const first=reviewPayload(descriptorForQuestion(concept,battle,selected));
 assert.match(first.context,/Question: First question/);
 assert.doesNotMatch(first.context,/Second question/);
});
