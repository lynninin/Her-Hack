import { getSubjects, growthStage, growthLabel } from './database.js';
import { getQuizHistory, summarize } from '../shared/learning.js';
import { formatAcademicText } from '../shared/academicNotation.js';

const subjects = getSubjects(), history = getQuizHistory();
const $ = id => document.getElementById(id);
const element = (tag, text, className) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
};
function treeImage(concept,x=50,y=80) {
  return `<image href="assets/trees/${growthStage(concept)}.png" x="${x-40}" y="${y-80}" width="80" height="80"/>`;
}
function islandGraphic(subject) {
  const concepts = subject.concepts.slice(0,3);
  return `<svg viewBox="0 0 320 250" aria-hidden="true"><image href="assets/terrain/island.png" x="0" y="-5" width="320" height="320"/>${concepts.map((c,i)=>treeImage(c,160+(i-(concepts.length-1)/2)*65,135+(i%2)*14)).join('')}</svg>`;
}
function progressBar(mastered,total) {
  const bar = element('progress'); bar.max = total || 1; bar.value = mastered; bar.setAttribute('aria-label','Mastery progress'); return bar;
}
function openSubject(subject) {
  $('world-page').hidden = true; $('subject-page').hidden = false;
  $('subject-title').textContent = subject.name;
  $('subject-progress').textContent = `${subject.concepts.filter(c=>c.mastered).length}/${subject.concepts.length} mastered`;
  $('concept-details').textContent = 'Select a tree to view its progress.';
  const container = $('tree-container'); container.replaceChildren();
  for (const c of subject.concepts) {
    const tile = element('button',null,'tree-tile');
    tile.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${treeImage(c)}</svg>`;
    tile.append(element('p',formatAcademicText(c.name,subject.name)),element('small',growthLabel(c),'stage-label'));
    tile.addEventListener('click',()=> {
      $('concept-details').textContent = `${formatAcademicText(c.name,subject.name)} · ${growthLabel(c)}${c.accuracy == null ? '' : ' · '+Math.round(c.accuracy*100)+'% correct'}${c.animationReviewed ? ' · Animation reviewed ✓' : ''}`;
    });
    container.append(tile);
  }
  $('back-button').focus();
}
function renderWorld() {
  const container = $('island-container'); container.replaceChildren();
  if (!subjects.length) {
    const empty = element('div',null,'kf-empty-forest');
    const tree = element('img'); tree.src='assets/trees/seed.png'; tree.alt='';
    const link = element('a','Start a quiz','kf-action'); link.href='../battle.html';
    empty.append(tree,element('h2','Plant your first seed'),link); container.append(empty);
  }
  for (const subject of subjects) {
    const island = element('button',null,'island');
    island.innerHTML = islandGraphic(subject);
    const mastered = subject.concepts.filter(c=>c.mastered).length;
    const learned = subject.concepts.filter(c=>c.answered || c.animationReviewed).length;
    const label = element('div',null,'island-label');
    label.append(element('h2',subject.name),element('p',`${learned} learned · ${mastered}/${subject.concepts.length} mastered`),progressBar(mastered,subject.concepts.length));
    island.append(label); island.addEventListener('click',()=>openSubject(subject)); container.append(island);
  }
}
function renderHistory() {
  const root = $('history-list');
  $('history-count').textContent = `${history.length} attempts`;
  if (!history.length) { root.append(element('p','No quizzes yet.','muted')); return; }
  for (const [i,battle] of history.entries()) {
    const result = summarize(battle.quiz,battle.answers);
    const details = element('details',null,'history-entry');
    const summary = element('summary');
    const copy = element('div',null,'history-copy');
    const when = battle.updatedAt ? new Date(battle.updatedAt).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}) : 'Earlier record';
    copy.append(element('strong',battle.quiz.subject || 'Study Material'),element('small',`Quiz ${history.length-i} · ${when} · ${result.answered}/${result.total} answered${battle.phase === 'abandoned' ? ' · Incomplete' : battle.phase !== 'finished' ? ' · In progress' : ''}`));
    summary.append(copy,element('span',`${result.accuracy}%`,'history-score')); details.append(summary);
    const body = element('div',null,'history-detail');
    body.append(element('p',`${result.correct}/${result.answered} correct`,'muted'));
    for (const q of battle.quiz.questions) {
      if (!Object.hasOwn(battle.answers,q.id)) continue;
      const correct = battle.answers[q.id]===q.correctIndex;
      const item=element('div',null,'history-question');
      item.append(element('strong',(correct?'✓ ':'✕ ')+formatAcademicText(q.prompt,battle.quiz.subject)),element('small','Your answer: '+formatAcademicText(q.options[battle.answers[q.id]],battle.quiz.subject)));
      if (!correct) item.append(element('small','Correct: '+formatAcademicText(q.options[q.correctIndex],battle.quiz.subject)));
      body.append(item);
    }
    if (result.weak.length) {
      const link=element('a','Review missed concepts →','kf-action');
      link.href='../animations/animation.html?attempt='+encodeURIComponent(battle.attemptId); body.append(link);
    }
    const retry=element("a","Retry quiz","kf-outline"); retry.href="../battle.html?retry="+encodeURIComponent(battle.attemptId); body.append(retry);
    details.append(body); root.append(details);
  }
}
$('back-button').addEventListener('click',()=>{
  $('subject-page').hidden=true; $('world-page').hidden=false; $('island-container').querySelector('button')?.focus();
});
const all = subjects.flatMap(s=>s.concepts);
$('learned-count').textContent = all.filter(c=>c.answered||c.animationReviewed).length;
$('mastered-count').textContent = all.filter(c=>c.mastered).length;
$('streak').textContent = all.filter(c=>c.animationReviewed).length;
$('quiz-count').textContent = history.filter(b=>b.phase==='finished').length;
$('review-count').textContent = all.filter(c=>c.mastered===false).length+' concepts to practice';
renderWorld(); renderHistory();
