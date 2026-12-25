import { getLatestSummary } from './learning.js';
import { getSubjects } from '../forest/database.js';
const result = getLatestSummary();
const concepts = getSubjects().flatMap(s => s.concepts);
if (result) {
  document.getElementById('battle-progress').textContent = result.answered + '/' + result.total + ' answered · ' + result.accuracy + '% correct';
  document.getElementById('animation-progress').textContent = result.weak.length + ' concepts to review';
}
if (concepts.length) document.getElementById('forest-progress').textContent = concepts.filter(c => c.mastered).length + '/' + concepts.length + ' concepts mastered';
