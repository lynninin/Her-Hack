const demoSubjects = [
    {
        id: "physics",
        name: "Physics",
        concepts: [
            { id: "Kinematics", name: "Kinematics", mastered: true },
            { id: "Dynamics", name: "Dynamics", mastered: true },
            { id: "Torque", name: "Torque", mastered: false },
            { id: "SHM", name: "SHM", mastered: null },
            { id: "Waves", name: "Waves", mastered: true }
        ]
    },
    {
        id: "calculus",
        name: "Calculus",
        concepts: [
            { name: "Limits", mastered: true },
            { name: "Derivatives", mastered: true },
            { name: "Integration", mastered: false }
        ]
    },
    {
        id: "cs",
        name: "Computer Science",
        concepts: [
            { name: "Arrays", mastered: true },
            { name: "Pointers", mastered: false },
            { name: "Recursion", mastered: null }
        ]
    }
];

const storageKey = "knowledge-forest:subjects";

function readSubjects() {
    try {
        const stored = JSON.parse(localStorage.getItem(storageKey));
        return Array.isArray(stored) ? stored : [];
    } catch {
        return [];
    }
}

export function getSubjects() {
    const subjects = readSubjects();
    return subjects.length ? subjects : demoSubjects;
}

export function recordStudyResults(quiz, answers) {
    const scores = new Map();
    for (const question of quiz.questions) {
        if (!Object.hasOwn(answers, question.id)) continue;
        const id = String(question.conceptId);
        const score = scores.get(id) ?? { correct: 0, answered: 0 };
        score.answered++;
        if (answers[question.id] === question.correctIndex) score.correct++;
        scores.set(id, score);
    }
    if (!scores.size) return;

    const name = quiz.subject || "Study Material";
    const id = name.toLowerCase();
    const subjects = readSubjects();
    let subject = subjects.find(item => item.id === id);
    if (!subject) {
        subject = { id, name, concepts: [] };
        subjects.push(subject);
    }
    for (const concept of quiz.concepts) {
        const score = scores.get(String(concept.id));
        const existing = subject.concepts.find(item => item.name === concept.title);
        if (!score && existing) continue;
        const accuracy = score ? score.correct / score.answered : null;
        const progress = {
            id: concept.title, name: concept.title, accuracy,
            mastered: accuracy === null ? null : accuracy >= 0.8,
        };
        if (existing) Object.assign(existing, progress);
        else subject.concepts.push(progress);
    }

    try {
        localStorage.setItem(storageKey, JSON.stringify(subjects));
    } catch {
        // Browser storage is optional for the learning flow.
    }
}
