
// ========================================
// 1. Calculate overall learning progress
// ========================================

export function calculateProgress(subjects) {

    let total = 0;
    let mastered = 0;
    let needsPractice = 0;
    let notStarted = 0;

    for (const subject of subjects) {

        total += subject.concepts.length;

        for (const concept of subject.concepts) {

            if (concept.mastered === true) {
                mastered++;
            }

            else if (concept.mastered === false) {
                needsPractice++;
            }

            else {
                notStarted++;
            }
        }
    }

    return {
        totalSubjects: subjects.length,
        totalConcepts: total,
        mastered: mastered,
        needsPractice: needsPractice,
        notStarted: notStarted
    };
}


// ========================================
// 2. Calculate individual subject progress
// ========================================

export function getSubjectProgress(subject) {

    let mastered = 0;

    for (const concept of subject.concepts) {

        if (concept.mastered === true) {
            mastered++;
        }
    }

    const total = subject.concepts.length;

    const percentage = total === 0
        ? 0
        : (mastered / total) * 100;

    return {
        mastered: mastered,
        total: total,
        percentage: percentage
    };
}


// ========================================
// 3. Identify concepts that need practice
// ========================================

export function getWeakConcepts(subjects) {

    const weakConcepts = [];

    for (const subject of subjects) {

        for (const concept of subject.concepts) {

            if (concept.mastered === false) {

                weakConcepts.push({
                    subjectId: subject.id,
                    subjectName: subject.name,
                    conceptId: concept.id,
                    conceptName: concept.name
                });
            }
        }
    }

    return weakConcepts;
}


// ========================================
// 4. Calculate consecutive study days
// ========================================

export function getLearningStreak() {

    let streak = 0;

    const date = new Date();

    const todayKey =
        "studyTime:" + date.toDateString();

    // If the user has not studied today,
    // begin checking from yesterday.

    if (Number(localStorage.getItem(todayKey)) <= 0) {

        date.setDate(date.getDate() - 1);
    }

    // Check previous study records

    while (true) {

        const key =
            "studyTime:" + date.toDateString();

        const studyTime =
            Number(localStorage.getItem(key)) || 0;

        if (studyTime <= 0) {
            break;
        }

        streak++;

        date.setDate(date.getDate() - 1);
    }

    return streak;
}

export function getGrowthStage(accuracy) {

    if (accuracy == null) {
        return "seed";
    }

    else if (accuracy < 0.5) {
        return "sprout";
    }

    else if (accuracy < 0.8) {
        return "sapling";
    }

    else {
        return "tree";
    }
}