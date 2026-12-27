import { summarize } from '../shared/learning.js';
const storageKey = 'knowledge-forest:subjects';
const sampleSubjects = {
  'linked-list-insertion': 'Computer Science',
  'balanced-forces': 'Physics',
  'historical-timeline': 'Humanities'
};
export function normalizeName(name) {
  return String(name || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}
export function subjectFor(subjectName, conceptId) {
  const name = String(subjectName || 'Study Material').trim() || 'Study Material';
  const id = normalizeName(name);
  if (id === 'sample practice' && sampleSubjects[conceptId]) return sampleSubjects[conceptId];
  return ({'computer science':'Computer Science', 'physics':'Physics', 'humanities':'Humanities', 'mathematics':'Mathematics', 'math':'Mathematics', 'maths':'Mathematics'})[id] || name;
}
function save(subjects) {
  try { localStorage.setItem(storageKey, JSON.stringify(subjects)); return true; } catch { return false; }
}
function locate(subjects, subjectName, conceptId, title) {
  const name = subjectFor(subjectName, conceptId), id = normalizeName(name);
  const subject = subjects.find(s => s.id === id);
  // Concept IDs from separate PDFs can collide; deduplicate by normalized title.
  const concept = title
    ? subject?.concepts.find(c => normalizeName(c.name) === normalizeName(title))
    : subject?.concepts.find(c => c.sourceId === String(conceptId) || c.sourceIds?.includes(String(conceptId)));
  return {name,id,subject,concept};
}
function upsert(subjects, subjectName, conceptId, data) {
  let {name,id,subject,concept} = locate(subjects,subjectName,conceptId,data.name);
  if (!subject) { subject = {id,name,concepts:[]}; subjects.push(subject); }
  if (!concept) {
    concept = {id:normalizeName(data.name),name:data.name,sourceId:String(conceptId),answered:0,correct:0,accuracy:null,mastered:null};
    subject.concepts.push(concept);
  }
  const aliases = new Set([concept.sourceId,...(concept.sourceIds || []),...(data.sourceIds || []),String(conceptId)]);
  // A later discovery alone cannot erase previously answered or reviewed progress.
  if (data.answered || !concept.answered) {
    for (const key of ['answered','correct','accuracy','mastered']) if (key in data) concept[key] = data[key];
  }
  if (data.summary) concept.summary = data.summary;
  concept.animationReviewed = Boolean(concept.animationReviewed || data.animationReviewed);
  concept.sourceIds = [...aliases].filter(Boolean);
  return concept;
}
export function getSubjects() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (!Array.isArray(stored)) return [];
    const migrated = [];
    for (const s of stored) for (const c of s.concepts || []) {
      upsert(migrated,s.name,c.sourceId || c.id,c);
    }
    if (JSON.stringify(stored) !== JSON.stringify(migrated)) save(migrated);
    return migrated;
  } catch { return []; }
}
export function recordStudyResults(quiz, answers) {
  const result = summarize(quiz, answers);
  if (!result.answered) return true;
  const subjects = getSubjects();
  for (const c of result.concepts) {
    upsert(subjects, quiz.subject, c.id, {name:c.title,summary:c.summary,accuracy:c.accuracy,answered:c.answered,correct:c.correct,
      mastered:c.accuracy === null ? null : c.accuracy >= .8});
  }
  return save(subjects);
}
export function isAnimationReviewed(subjectName, conceptId, descriptor) {
  return Boolean(locate(getSubjects(),subjectName,conceptId,descriptor?.title).concept?.animationReviewed);
}
export function markAnimationReviewed(subjectName, conceptId, descriptor) {
  const subjects = getSubjects();
  const {concept} = locate(subjects,subjectName,conceptId,descriptor?.title);
  if (concept) concept.animationReviewed = true;
  else if (descriptor?.title) upsert(subjects,subjectName,conceptId,{name:descriptor.title,summary:descriptor.summary,animationReviewed:true});
  else return false;
  return save(subjects);
}
export function growthStage(concept) {
  if (concept.mastered === true) return 'tree';
  if (concept.animationReviewed) return 'sapling';
  if (concept.answered) return 'sprout';
  return 'seed';
}
export function growthLabel(concept) {
  return {tree:'Mastered',sapling:'Reviewed',sprout:'Practiced',seed:'Discovered'}[growthStage(concept)];
}
