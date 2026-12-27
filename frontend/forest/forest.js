import { getSubjects, growthStage, growthLabel } from './database.js';
import { getQuizHistory } from '../shared/learning.js';
import { renderQuizHistory } from './historyReview.js';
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
  $('history-count').textContent = history.length + (history.length===1?' attempt':' attempts');
  renderQuizHistory($('history-list'),history,new URLSearchParams(location.search).get('attempt'));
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
