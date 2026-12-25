import { summarize } from '../shared/learning.js';
const storageKey = "knowledge-forest:subjects";
export function getSubjects() {
    try {
        const stored = JSON.parse(localStorage.getItem(storageKey));
        return Array.isArray(stored) ? stored : [];
    } catch { return []; }
}
function save(subjects) {
    try { localStorage.setItem(storageKey, JSON.stringify(subjects)); return true; } catch { return false; }
}
export function recordStudyResults(quiz, answers) {
    const result = summarize(quiz, answers);
    if (!result.answered) return;
    const name = quiz.subject || "Study Material", id = name.toLowerCase();
    const subjects = getSubjects();
    let subject = subjects.find(item => item.id === id);
    if (!subject) { subject = { id, name, concepts: [] }; subjects.push(subject); }
    for (const c of result.concepts) {
        const existing = subject.concepts.find(item => item.sourceId === c.id || item.name === c.title);
        if (!c.answered && existing) continue;
        const progress = { id: c.title, sourceId: c.id, name: c.title, summary: c.summary, accuracy: c.accuracy,
            answered: c.answered, correct: c.correct, mastered: c.accuracy === null ? null : c.accuracy >= 0.8 };
        if (existing) Object.assign(existing, progress); else subject.concepts.push(progress);
    }
    save(subjects);
}
export function isAnimationReviewed(subjectName, conceptId) {
    return Boolean(getSubjects().find(s => s.id === (subjectName || 'Study Material').toLowerCase())?.concepts.find(c => c.sourceId === String(conceptId))?.animationReviewed);
}
export function markAnimationReviewed(subjectName, conceptId, descriptor) {
    const name = subjectName || 'Study Material', id = name.toLowerCase();
    const subjects = getSubjects();
    let subject = subjects.find(s => s.id === id);
    let concept = subject?.concepts.find(c => c.sourceId === String(conceptId));
    // A bundled quest may be reviewed before taking its quiz. Plant an unmastered seed.
    if (!concept && descriptor?.title) {
        if (!subject) { subject = { id, name, concepts: [] }; subjects.push(subject); }
        concept = { id: descriptor.title, sourceId: String(conceptId), name: descriptor.title,
            summary: descriptor.summary, accuracy: null, answered: 0, correct: 0, mastered: null };
        subject.concepts.push(concept);
    }
    if (!concept) return false;
    concept.animationReviewed = true;
    return save(subjects);
}
