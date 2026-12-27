// Keep each quiz question's exact evidence and review status separate.
const KEY='knowledge-forest:question-review-v1';
export function questionsForConcept(battle,conceptId){
 return (battle?.quiz?.questions||[]).filter(q=>String(q.conceptId)===String(conceptId));
}
export function descriptorForQuestion(concept,battle,question){
 if(!question)return {...concept,sourceQuestions:questionsForConcept(battle,concept.id).map(q=>q.prompt||q.question).filter(Boolean)};
 const chosen=battle.answers?.[question.id],selected=question.options?.[chosen],expected=question.options?.[question.correctIndex];
 const evidence={prompt:question.prompt||question.question,selected:selected??'Not answered',expected:expected??'Not supplied',explanation:question.explanation||'',misconception:question.optionMisconceptions?.[chosen]||''};
 return {...concept,mistakes:chosen!==undefined&&chosen!==question.correctIndex?[evidence]:[],sourceQuestions:[evidence.prompt],questionReview:evidence};
}
const read=()=>{try{const data=JSON.parse(localStorage.getItem(KEY)||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{}}catch{return {}}};
const key=(attemptId,qid)=>JSON.stringify([String(attemptId),String(qid)]);
export function questionReviewed(attemptId,qid){return !!read()[key(attemptId,qid)]}
export function saveQuestionReview(attemptId,qid){
 try{const data=read();data[key(attemptId,qid)]=true;localStorage.setItem(KEY,JSON.stringify(data));return true}catch{return false}
}

// Both Battle prefetch and the cinema must use identical evidence and
// question identity, otherwise the expensive prepared lesson is discarded.
export function selectQuestionForReview(battle,conceptId,preferred=''){
 const questions=questionsForConcept(battle,conceptId);
 return questions.find(q=>String(q.id)===String(preferred))||
  questions.find(q=>battle.answers?.[q.id]!==q.correctIndex&&!questionReviewed(battle.attemptId,q.id))||questions[0];
}
