import { getLatestSummary } from './learning.js';
import { getSubjects } from '../forest/database.js';
const result = getLatestSummary();
const concepts = getSubjects().flatMap(s => s.concepts);
if (result) {
  document.getElementById('battle-progress').textContent = result.answered + '/' + result.total + ' answered · ' + result.accuracy + '% correct';
  document.getElementById('animation-progress').textContent = result.weak.length + ' concepts to review';
}
if (concepts.length) document.getElementById('forest-progress').textContent = concepts.filter(c => c.mastered).length + '/' + concepts.length + ' concepts mastered';

import { initForestMap } from './forest-map.js';
const map = document.getElementById('forest-map');
const world = map && initForestMap(map);
if (world) {
  let travelling = false;
  document.querySelectorAll('[data-destination]').forEach(link => link.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (travelling) return;
    travelling = true;
    const key = link.dataset.destination;
    const names = {battle:'Battle arena',animation:'Woodland cinema',forest:'Your estate'};
    document.querySelectorAll('[data-destination="'+key+'"]').forEach(el=>el.classList.add('is-travelling'));
    document.getElementById('travel-status').textContent = 'Heading to '+names[key]+'…';
    world.travel(key, () => location.assign(link.href));
  }));
  window.addEventListener('pageshow', event => { if(event.persisted) travelling=false; });
}
