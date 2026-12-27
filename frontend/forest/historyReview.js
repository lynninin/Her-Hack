import { summarize } from '../shared/learning.js';
import { formatAcademicText } from '../shared/academicNotation.js';

const el=(tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text!==null&&text!==undefined)node.textContent=text;
  if(cls)node.className=cls;
  return node;
};
const button=(text,cls)=>{
  const node=el('button',text,cls);
  node.type='button';
  return node;
};
const link=(text,href,cls)=>{
  const node=el('a',text,cls);node.href=href;return node;
};
const subjectName=battle=>battle.quiz.subject||'Study material';
const attemptDate=battle=>battle.updatedAt?new Date(battle.updatedAt).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'Earlier record';
const attemptStatus=battle=>battle.phase==='abandoned'?'Incomplete':battle.phase!=='finished'?'In progress':'Completed';
export function reviewRows(battle) {
  const titles=new Map((battle.quiz.concepts||[]).map(c=>[String(c.id),c.title]));
  return (battle.quiz.questions||[]).flatMap((question,index)=>{
    if(!Object.hasOwn(battle.answers,question.id))return [];
    const chosen=battle.answers[question.id];
    return [{question,index,chosen,correct:chosen===question.correctIndex,concept:titles.get(String(question.conceptId))||'Question'}];
  });
}
export function filterReviewRows(rows,filter) {
  return filter==='mistakes'?rows.filter(r=>!r.correct):filter==='correct'?rows.filter(r=>r.correct):rows;
}
export function initialReviewFilter(rows) {return rows.some(r=>!r.correct)?'mistakes':'all';}

export function renderQuizHistory(root,history,requestedAttempt) {
  root.replaceChildren();
  if(!history.length){root.append(el('p','No quizzes yet.','muted'));return;}
  let active=history.find(b=>b.attemptId===requestedAttempt)||history[0];
  let subject='all',filter='all',selectedId=null;
  const layout=el('div',null,'review-workspace');
  const rail=el('aside',null,'review-attempts');
  rail.setAttribute('aria-label','Quiz attempts');
  const railTitle=el('div',null,'review-rail-title');
  railTitle.append(el('h3','Attempts'),el('span',String(history.length),'review-count-pill'));
  rail.append(railTitle);
  const unique=[...new Set(history.map(subjectName))];
  let select;
  if(unique.length>1){
    select=el('select',null,'review-subject-select');
    select.setAttribute('aria-label','Filter quiz history by subject');
    const all=el('option','All subjects');all.value='all';select.append(all);
    unique.forEach(name=>{const option=el('option',name);option.value=name;select.append(option);});
    select.addEventListener('change',()=>{
      subject=select.value;
      const attempts=visibleAttempts();
      if(!attempts.includes(active)) chooseAttempt(attempts[0]);else renderAttempts();
    });
    rail.append(select);
  }
  const attemptList=el('div',null,'review-attempt-list');rail.append(attemptList);
  const main=el('section',null,'review-main');
  main.setAttribute('aria-label','Selected quiz review');
  layout.append(rail,main);root.append(layout);
  function visibleAttempts(){return subject==='all'?history:history.filter(b=>subjectName(b)===subject);}
  function renderAttempts(){
    attemptList.replaceChildren();
    for(const battle of visibleAttempts()){
      const r=summarize(battle.quiz,battle.answers);
      const b=button(null,'review-attempt');
      const copy=el('div',null,'review-attempt-copy');
      copy.append(el('strong',subjectName(battle)),el('small','Quiz '+(history.length-history.indexOf(battle))+' · '+attemptDate(battle)));
      b.append(copy,el('span',r.accuracy==null?'—':r.accuracy+'%','review-attempt-score'));
      b.setAttribute('aria-pressed',String(battle===active));
      b.addEventListener('click',()=>chooseAttempt(battle,true));
      attemptList.append(b);
    }
  }
  function chooseAttempt(battle,restoreFocus=false){
    if(!battle)return;
    active=battle;const rows=reviewRows(active);
    filter=initialReviewFilter(rows);
    selectedId=filterReviewRows(rows,filter)[0]?.question.id??null;
    renderAttempts();renderMain();
    if(restoreFocus)attemptList.querySelector('[aria-pressed="true"]')?.focus();
  }
  function renderMain(){
    const rows=reviewRows(active), r=summarize(active.quiz,active.answers);
    const mistakes=rows.filter(row=>!row.correct).length;
    const good=rows.length-mistakes;
    const fmt=text=>formatAcademicText(text??'',subjectName(active));
    main.replaceChildren();
    const overview=el('div',null,'review-overview');
    const score=el('div',null,'review-ring');score.style.setProperty('--score',String(r.accuracy??0)+'%');
    score.setAttribute('aria-label',r.accuracy==null?'No answers':r.accuracy+' percent correct');
    const scoreInner=el('div',null,'review-ring-inner');
    scoreInner.append(el('strong',r.accuracy==null?'—':r.accuracy+'%'),el('small','Accuracy'));
    score.append(scoreInner);
    const intro=el('div',null,'review-overview-copy');
    intro.append(el('div',attemptStatus(active)+' · '+attemptDate(active),'review-overview-meta'),el('h3',subjectName(active)));
    const stats=el('div',null,'review-overview-stats');
    const correct=el('span',null,'review-stat-good');correct.append(el('b',String(good)),el('span','correct'));
    const wrong=el('span',null,'review-stat-wrong');wrong.append(el('b',String(mistakes)),el('span','to revisit'));
    stats.append(correct,wrong);
    if(r.total>r.answered){const unanswered=el('span',null,'review-stat-pending');unanswered.append(el('b',String(r.total-r.answered)),el('span','unanswered'));stats.append(unanswered);}
    intro.append(stats);
    const retry=link('↻ Retry quiz','../battle.html?retry='+encodeURIComponent(active.attemptId),'review-retry');
    overview.append(score,intro,retry);main.append(overview);
    const tabs=el('div',null,'review-filter');
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Filter questions');
    for(const [key,label,count] of [['mistakes','To revisit',mistakes],['correct','Correct',good],['all','All',rows.length]]){
      const b=button(null,'review-filter-btn');b.append(el('span',label),el('span',String(count),'review-filter-count'));
      b.setAttribute('aria-pressed',String(filter===key));
      b.addEventListener('click',()=>{filter=key;const items=filterReviewRows(rows,filter);if(!items.some(x=>x.question.id===selectedId))selectedId=items[0]?.question.id??null;renderMain();main.querySelector('.review-filter-btn[aria-pressed="true"]')?.focus();});
      tabs.append(b);
    }
    main.append(tabs);
    const items=filterReviewRows(rows,filter);
    if(!items.length){
      const empty=el('div',null,'review-empty');
      empty.append(el('span',filter==='mistakes'?'✓':'—','review-empty-icon'),el('h3',filter==='mistakes'?'No mistakes to revisit':'No questions in this view'),el('p',filter==='mistakes'?'Nice work! You can review your correct answers too.':'Try another question filter.'));
      main.append(empty);return;
    }
    const selected=items.find(row=>row.question.id===selectedId)||items[0];selectedId=selected.question.id;
    const nav=el('div',null,'review-question-nav');
    nav.setAttribute('role','group');nav.setAttribute('aria-label','Choose a question');
    for(const row of items){
      const b=button(null,'review-number '+(row.correct?'is-correct':'is-missed'));
      b.append(el('span',String(row.index+1)),el('small',row.correct?'✓':'×'));
      b.setAttribute('aria-label','Question '+(row.index+1)+', '+(row.correct?'correct':'needs review'));
      b.setAttribute('aria-pressed',String(row===selected));
      b.addEventListener('click',()=>{selectedId=row.question.id;renderMain();main.querySelector('.review-number[aria-pressed="true"]')?.focus();});
      nav.append(b);
    }
    main.append(nav);
    const q=selected.question;
    const detail=el('article',null,'review-focus');
    const heading=el('div',null,'review-focus-heading');
    const concept=el('div',null,'review-concept');
    concept.append(el('span','Question '+(selected.index+1)+' of '+r.total,'review-question-index'),el('h3',fmt(selected.concept)));
    const status=el('span',selected.correct?'✓ Correct':'× To revisit','review-status-chip '+(selected.correct?'is-correct':'is-missed'));
    heading.append(concept,status);
    detail.append(heading,el('p',fmt(q.prompt),'review-prompt'));
    const pair=el('div',null,'review-answer-pair'+(selected.correct?' single':''));
    function answerCard(label,value,kind,symbol){
      const card=el('div',null,'review-answer-card '+kind);
      const top=el('div',null,'review-answer-label');top.append(el('span',symbol,'review-answer-icon'),el('span',label));
      card.append(top,el('p',fmt(value)||'—','review-answer-value'));return card;
    }
    pair.append(answerCard(selected.correct?'Your answer · correct':'Your answer',q.options?.[selected.chosen],selected.correct?'right':'wrong',selected.correct?'✓':'×'));
    if(!selected.correct)pair.append(answerCard('Correct answer',q.options?.[q.correctIndex],'right','✓'));
    detail.append(pair);
    const explanation=q.explanation, misconception=!selected.correct?q.optionMisconceptions?.[selected.chosen]:null;
    if(explanation||misconception){
      const more=el('details',null,'review-explanation');
      more.append(el('summary','Why? View explanation'));
      if(misconception)more.append(el('p',fmt(misconception),'review-misconception'));
      if(explanation)more.append(el('p',fmt(explanation)));
      detail.append(more);
    }
    const actions=el('div',null,'review-footer');
    if(!selected.correct&&q.conceptId!=null){
      actions.append(link('▶  Review animation','../animations/animation.html?attempt='+encodeURIComponent(active.attemptId)+'&concept='+encodeURIComponent(q.conceptId),'review-cta'));
    }
    const page=el('div',null,'review-pager');
    const pos=items.indexOf(selected);
    const prev=button('‹','review-page-btn'),next=button('›','review-page-btn');
    prev.setAttribute('aria-label','Previous question');next.setAttribute('aria-label','Next question');
    prev.disabled=pos===0;next.disabled=pos===items.length-1;
    function move(delta){selectedId=items[pos+delta].question.id;renderMain();const focus=main.querySelector(delta>0?'.review-page-btn:last-child':'.review-page-btn:first-child');if(focus&&!focus.disabled)focus.focus();else main.querySelector('.review-number[aria-pressed="true"]')?.focus();}
    prev.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
    page.append(prev,el('span',(pos+1)+' / '+items.length,'review-page-count'),next);actions.append(page);
    detail.append(actions);main.append(detail);
  }
  chooseAttempt(active);
}
