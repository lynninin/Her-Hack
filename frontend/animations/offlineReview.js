// Source notes are never a visual lesson and must not be rendered on the
// cinema canvas or awarded animation completion. The quiz's own rationale is
// retained verbatim where available; an answer key is not a new explanation.
const cut=(s,n)=>[...String(s||'').trim()].slice(0,n).join('');
export function evidencePlan(input){
 const ctx=input.context||'';
 const matches=[...ctx.matchAll(/^Question:\s*(.+)\nI answered:\s*([^\n]*)\nCorrect:\s*([^\n]*)(?:\nExplanation:\s*([^\n]*))?/gm)].slice(0,2);
 const title=cut(input.question.match(/^Explain (.+?) in a short visual lesson/i)?.[1]||input.question,100)||'Concept review';
 const summary=ctx.split('\n').filter(l=>l&&!/^(Question:|I answered:|Correct:|Explanation:)/.test(l)).join(' ');
 const steps=[];
 for(const m of matches){
  const selected=cut(m[2],110)||'No answer',correct=cut(m[3],110)||'Not provided';
  if(m[4]?.trim())steps.push({description:cut(m[4],500),panel:{kind:'guided',heading:'Why the answer works',items:[{label:'Question',value:cut(m[1],110)||title},{label:'Quiz answer key',value:correct}]}});
  else steps.push({description:cut(m[1],500),panel:{kind:'comparison',heading:'Saved quiz feedback',items:[{label:'Your answer',value:selected},{label:'Quiz answer key',value:correct}]}});
 }
 if(!steps.length)steps.push({description:cut(summary||ctx||title,500),panel:{kind:'guided',heading:'Source notes',items:[{label:'Topic',value:cut(title,110)}]}});
 return {description:'Saved quiz notes · not an animation.',steps};
}
