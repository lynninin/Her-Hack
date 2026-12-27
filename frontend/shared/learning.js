// Browser-local learning state shared by all four pages. No PDF bytes are stored.
const key = 'knowledge-forest:learning-v1';
function read() {
  try { return migrate(JSON.parse(localStorage.getItem(key)) || {}); } catch { return {}; }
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
    else c.mistakes.push({ prompt: q.prompt, selected: q.options[answers[q.id]], expected: q.options[q.correctIndex], ...(typeof q.explanation==="string"&&q.explanation.trim()?{explanation:q.explanation}:{}), ...(typeof q.optionMisconceptions?.[answers[q.id]]==="string"?{misconception:q.optionMisconceptions[answers[q.id]]}:{}) });
  }
  return { answered, correct, total: quiz.questions.length, accuracy: answered ? Math.round(100 * correct / answered) : null,
    concepts: concepts.map(c => ({ ...c, accuracy: c.answered ? c.correct / c.answered : null })),
    weak: concepts.filter(c => c.correct < c.answered).sort((a,b) => a.correct/a.answered - b.correct/b.answered) };
}
// Historical attempts use a local ID, not the Gemini quiz ID (which can be reused).
function makeId() { return globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2); }
function migrate(state) {
  if (Array.isArray(state.history)) return state;
  state.history = [];
  const same = state.active && state.latest && JSON.stringify(state.active) === JSON.stringify(state.latest);
  for (const battle of [state.latest, same ? null : state.active]) {
    if (!battle?.quiz) continue;
    battle.attemptId = makeId();
    battle.updatedAt = null; // V1 did not record a date; don't invent one.
    if (Object.keys(battle.answers || {}).length) state.history.push(battle);
  }
  if (same) state.active = state.latest;
  write(state);
  return state;
}
export function saveBattle(quiz, answers, phase) {
  const state = read();
  const previous = state.active;
  if (phase === "ready") archiveActive(state);
  const attemptId = phase === 'ready' || !previous ? makeId() : previous.attemptId;
  const battle = { quiz, answers, phase, attemptId, updatedAt: new Date().toISOString() };
  state.active = battle;
  if (Object.keys(answers).length) {
    state.latest = battle;
    const index = state.history.findIndex(b => b.attemptId === attemptId);
    if (index >= 0) state.history[index] = battle; else state.history.push(battle);
  }
  return write(state);
}
function archiveActive(state) {
  const b = state.active;
  if (b?.phase !== 'playing' || !Object.keys(b.answers || {}).length) return;
  const entry = state.history.find(h=>h.attemptId===b.attemptId);
  if (entry) entry.phase = 'abandoned';
  if (state.latest?.attemptId===b.attemptId) state.latest.phase = 'abandoned';
}
export function clearBattle() {
  const state = read();
  archiveActive(state);
  delete state.active;
  return write(state);
}
export function getBattle() { return read().active || null; }
export function getLatestBattle() { return read().latest || null; }
export function getQuizHistory() { return [...read().history || []].reverse(); }
export function getHistoricalBattle(id) { return getQuizHistory().find(b => b.attemptId === id) || null; }
export function getLatestSummary() { const b = getLatestBattle(); return b && summarize(b.quiz, b.answers); }
