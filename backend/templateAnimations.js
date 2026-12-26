import {validTeachingPlan,validPanel} from '../frontend/animations/templateContract.js';
import {createHash} from 'node:crypto';
const trim=(s,n)=>[...String(s||'').trim()].slice(0,n).join('');
const item=(label,value)=>({label,value});
const panel=(kind,heading,items)=>({kind,heading,items});
const step=(kind,heading,items,description,formula)=>({panel:panel(kind,heading,items),description,...(formula?{formula}:{})});
export function titleFor(question){
  return trim(question.match(/^Explain (.+?) in a short visual lesson/i)?.[1]||question,100)||'Concept review';
}
function quizEvidence(context){
  const matches=[...context.matchAll(/^Question:\s*(.+)\nI answered:\s*(.+)\nCorrect:\s*(.+)/gm)];
  return matches.slice(0,2).map(m=>({question:trim(m[1],350),selected:trim(m[2],110),expected:trim(m[3],110),fullExpected:trim(m[3],350)}));
}
function answerSteps(context){
  return quizEvidence(context).map(e=>step('comparison','Return to your quiz',[item('Your answer',e.selected),item('Quiz answer key',e.expected)],
    trim(e.question+' — The quiz answer key gives: '+e.fullExpected,500)));
}
export function matchesTopic(input,plan){
  const title=input.question.match(/^Explain (.+?) in a short visual lesson/i)?.[1];
  if(!title)return true;
  const ignore=new Set(['the','and','for','with','from','how','using','basic','core','concept','principle','introduction','application','rule','process','finding','correctly']);
  const tokens=(v)=>(String(v).toLowerCase().match(/[a-z]{3,}/g)||[]).filter(w=>!ignore.has(w)).map(w=>w.replace(/s$/,''));
  const expected=tokens(title),actual=tokens(JSON.stringify(plan));
  return !expected.length||expected.some(w=>actual.some(v=>v===w||(w.length>=5&&v.startsWith(w))));
}
export function compileTemplate(input,plan,{fallback=false,includeQuiz=true}={}){
  if(!fallback&&!validTeachingPlan(plan))throw Error('Invalid teaching plan');
  const steps=[...plan.steps,...(includeQuiz?answerSteps(input.context||''):[])];
  if(!steps.length||!steps.every(s=>validPanel(s.panel)))throw Error('Invalid panel');
  return {engine:'v3',presentation:'template',fallback,conceptId:input.conceptId||'v3-'+createHash('sha256').update(input.question).digest('hex').slice(0,16),title:titleFor(input.question),description:plan.description,renderer:'svg',
    steps:steps.map(s=>({...s,duration:Math.min(10000,Math.max(4000,2000+s.description.length*34)),objects:[]}))};
}
export function fallbackLesson(input){
  const evidence=quizEvidence(input.context||'');
  if(evidence.length)return compileTemplate(input,{description:'Quiz recap · an illustrated explanation is not available yet.',steps:answerSteps(input.context||'')},{fallback:true,includeQuiz:false});
  const q=(input.context||'').match(/^Question:\s*(.+)/m)?.[1]||input.question;
  return compileTemplate(input,{description:'The visual lesson is unavailable. This is a prompt recap, not a solved explanation.',steps:[step('guided','Review the question',[item('Topic',titleFor(input.question)),item('Focus','Try the animation again for an explanation.')],trim(q,500))]},{fallback:true,includeQuiz:false});
}
// Curated concrete examples. Never execute user or model code; these are
// teaching simulations, explicitly distinguished from an unseen quiz snippet.
export function curatedTemplate(input){
  const topic=titleFor(input.question);
  let plan;
  if(/constructors?\b/i.test(topic)&&/destructors?\b/i.test(topic)){
    plan={description:'C++ example: a Buffer owns a dynamically allocated array. Follow the object and its resource through their lifetimes.',steps:[
      step('state','Before construction',[item('Buffer object','Not alive'),item('Heap array','Not allocated')],'Entering a scope prepares storage for Buffer b. The constructor will initialize its members.'),
      step('state','Constructor runs',[item('Object b','data → array'),item('Heap array','new int[3]{1,2,3}')],'The constructor initializes data with the address of a newly allocated array. The object now owns this resource.','Buffer() : data(new int[3]{1,2,3}) {}'),
      step('state','Object is in use',[item('Object b','data[0] = 9'),item('Heap array','[9, 2, 3]')],'The object is alive; changing data[0] updates the owned array. The constructor does not run again for this assignment.'),
      step('state','Destructor runs',[item('Object b','Lifetime ends'),item('Heap array','Released by delete[]')],'When b leaves its scope, its destructor releases the owned array. This is a resource-owning example; not every destructor manually frees memory.','~Buffer() { delete[] data; }')
    ]};
  }else if(/linked list/i.test(topic)&&/insert/i.test(topic)){
    plan={description:'Singly linked list insertion example: insert X between A and B without losing the rest of the list.',steps:[
      step('sequence','Original list',[item('A','next → B'),item('B','next → nullptr')],'A points to B. The new node X is separate.'),
      step('state','Preserve the next link',[item('A','next → B'),item('X','next → B'),item('B','next → nullptr')],'Set X.next to A.next first, preserving the address of B.','X->next = A->next;'),
      step('sequence','Connect the new node',[item('A','next → X'),item('X','next → B'),item('B','next → nullptr')],'Change A.next to X. Following links now visits A, X, B.','A->next = X;')
    ]};
  }else if(/balanced forces|force[s]? in balance|newton.s first law/i.test(topic)){
    plan={description:'Example: a block on a horizontal surface. Compare equal opposing forces and then an unbalanced net force.',steps:[
      step('force','Equal opposing forces',[item('Leftward force','← 5 N'),item('Rightward force','5 N →')],'The forces are equal in magnitude and opposite in direction.','ΣFₓ = 0 N'),
      step('state','Zero acceleration',[item('Net force','0 N'),item('Acceleration','0 m/s²')],'Zero net force means no acceleration. The block can be at rest or moving at constant velocity.'),
      step('force','Change one force',[item('Leftward force','← 5 N'),item('Rightward force','8 N →')],'A larger rightward force produces a 3 N net force to the right, so the block accelerates rightward.','ΣFₓ = 8 − 5 = 3 N')
    ]};
  }
  if(!plan&&/historical timeline|chronological order/i.test(topic)&&/1990.*2010.*2020|historical timeline/i.test(topic+' '+input.context)){
    plan={description:'Example: arrange three years from earliest to latest.',steps:[
      step('timeline','Find the earliest year',[item('1990','Earliest')],'Compare the numerical year values. 1990 comes before 2010 and 2020.'),
      step('timeline','Add the next year',[item('1990','First'),item('2010','Second')],'2010 is later than 1990 but earlier than 2020.'),
      step('timeline','Complete the chronology',[item('1990','First'),item('2010','Second'),item('2020','Third')],'The order is oldest to newest.','1990 < 2010 < 2020')
    ]};
  }
  if(!plan&&/^photosynthesis(?: process)?$/i.test(topic)){
    plan={description:'The net chemical equation for photosynthesis. Track the inputs, light energy, and products.',steps:[
      step('reaction','Inputs and products',[item('Reactants','6 CO₂ + 6 H₂O'),item('Products','C₆H₁₂O₆ + 6 O₂')],'Plants use light energy to make carbohydrate from carbon dioxide and water. Oxygen is released.'),
      step('comparison','Count carbon atoms',[item('Reactants','6 carbon atoms'),item('Products','6 carbon atoms')],'Carbon is conserved: six carbon dioxide molecules provide six carbon atoms in glucose.'),
      step('state','Check the balanced equation',[item('Hydrogen','12 → 12 atoms'),item('Oxygen','18 → 18 atoms')],'The net equation conserves carbon, hydrogen, and oxygen atoms. Light provides energy; it is not an atom source.','6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂')
    ]};
  }
  return plan?compileTemplate(input,plan):null;
}
