import test from 'node:test';
import assert from 'node:assert/strict';
import GameEngine,{battleOutcome} from '../frontend/games/gameEngine.js';
import {summarize} from '../frontend/shared/learning.js';
function quiz(n){return {concepts:[],questions:Array.from({length:n},(_,i)=>({id:String(i),correctIndex:0}))}}
function play(n,correct){
 const q=quiz(n),answer={},g=new GameEngine();g.startGame();
 for(let i=0;i<n;i++){
  answer[String(i)]=i<correct?0:1;
  const s=summarize(q,answer);
  g.answer(s,i<correct);
  assert.equal(g.status,'playing','never finish before every question is answered');
 }
 const summary=summarize(q,answer);return {summary,g,outcome:g.finish(summary)};
}
test('one correct out of three no longer wins; result and HP agree',()=>{
 const {summary,g,outcome}=play(3,1);assert.equal(summary.accuracy,33);assert.equal(outcome,'gameover');assert.ok(g.combat.playerHP<g.combat.enemyHP);
});
test('majority wins, minority loses, equal answers draw, perfect scores win',()=>{
 for(const [n,c,status] of [[3,2,'victory'],[4,2,'draw'],[10,0,'gameover'],[10,10,'victory'],[9,4,'gameover'],[9,5,'victory'],[1,1,'victory'],[1,0,'gameover']]){
  const {outcome,g}=play(n,c);assert.equal(outcome,status);assert.equal(Math.round(g.combat.playerHP),Math.round(100*c/n));assert.equal(Math.round(g.combat.enemyHP),Math.round(100*(n-c)/n));
 }
});
test('reload derives identical HP and outcome from stored answers; incomplete attempts cannot win',()=>{
 const q=quiz(5),answers={'0':0,'1':0,'2':1};
 const s=summarize(q,answers),g=new GameEngine();g.startGame();g.syncResult(s);assert.equal(battleOutcome(s),'incomplete');assert.equal(g.finish(s),'incomplete');
 const restored=play(5,2);const other=new GameEngine();other.startGame();assert.equal(other.finish(restored.summary),restored.outcome);assert.deepEqual(other.getGameState(),restored.g.getGameState());
});
