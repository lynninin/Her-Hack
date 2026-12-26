// When the provider or network is unavailable, retain a usable source-based
// review. This is explicitly a quiz evidence walkthrough, not an AI solution.
const cut=(s,n)=>[...String(s||'').trim()].slice(0,n).join('');
const node=(label,detail)=>({label,...(detail?{detail}:{})});
const link=(from,to,label)=>({from,to,label});
export function evidencePlan(input){
 const ctx=input.context||'';
 const matches=[...ctx.matchAll(/^Question:\s*(.+)\nI answered:\s*([^\n]*)\nCorrect:\s*([^\n]*)/gm)].slice(0,2);
 const title=cut(input.question.match(/^Explain (.+?) in a short visual lesson/i)?.[1]||input.question,100)||'Concept review';
 const summary=ctx.split('\n').filter(l=>l&&!/^(Question:|I answered:|Correct:)/.test(l)).join(' ');
 const steps=[];
 for(const m of matches){
  const selected=cut(m[2],350)||'No answer',correct=cut(m[3],350)||'Not provided';
  steps.push({description:cut(m[1],500),panel:{kind:'flow',heading:'Identify the question',items:[{label:'Question',value:cut(m[1],110)||title}],data:{nodes:[node('Question'),node('Your choice'),node('Answer key')],links:[link(0,1,'attempt'),link(1,2,'check')],focus:0}}});
  steps.push({description:cut('Your choice: '+selected+' · Quiz answer key: '+correct,500),panel:{kind:'flow',heading:'Compare with the answer key',items:[{label:'Your answer',value:cut(selected,110)},{label:'Quiz answer key',value:cut(correct,110)}],data:{nodes:[node('Your choice',selected.length<=36?selected:undefined),node('Answer key',correct.length<=36?correct:undefined)],links:[link(0,1,'compare')],focus:1}}});
 }
 if(!steps.length){
  steps.push({description:cut(summary||ctx||title,500),panel:{kind:'flow',heading:'Review the source concept',items:[{label:'Topic',value:cut(title,110)}],data:{nodes:[node('Concept'),node('Source notes')],links:[link(0,1,'read')],focus:1}}});
 }
 return {description:'Source-based review · a full generated explanation is not included. Open the full lesson again for further detail.',steps};
}
