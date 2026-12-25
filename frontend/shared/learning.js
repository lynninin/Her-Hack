// Browser-local learning state shared by all four pages. No PDF bytes are stored.
const key = 'knowledge-forest:learning-v1';
function read() {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
function write(state) {
  try { localStorage.setItem(key, JSON.stringify(state)); return true; } catch { return false; }
}
export function summarize(quiz, answers) {
  const concepts = (quiz.concepts || []).map(c => ({ ...c, id: String(c.id), answered: 0, correct: 0, mistakes: [] }));
  const byId = new Map(concepts.map(c => [c.id, c]));
  let answered = 0, correct = 0;
  for (const q of quiz.questions || []) {
    if (!Object.hasOwn(answers, q.id)) continue;
    const ok = answers[q.id] === q.correctIndex;
    answered++; if (ok) correct++;
    const c = byId.get(String(q.conceptId));
    if (!c) continue;
    c.answered++; if (ok) c.correct++;
    else c.mistakes.push({ prompt: q.prompt, selected: q.options[answers[q.id]], expected: q.options[q.correctIndex] });
  }
  return { answered, correct, total: quiz.questions.length, accuracy: answered ? Math.round(100 * correct / answered) : null,
    concepts: concepts.map(c => ({ ...c, accuracy: c.answered ? c.correct / c.answered : null })),
    weak: concepts.filter(c => c.correct < c.answered).sort((a,b) => a.correct/a.answered - b.correct/b.answered) };
}
export function saveBattle(quiz, answers, phase) {
  const state = read();
  const battle = { quiz, answers, phase };
  state.active = battle;
  if (Object.keys(answers).length) state.latest = battle;
  return write(state);
}
export function getBattle() { return read().active || null; }
export function getLatestBattle() { return read().latest || null; }
export function getLatestSummary() { const b = getLatestBattle(); return b && summarize(b.quiz, b.answers); }
