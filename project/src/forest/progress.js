const storageKey = 'knowledge-forest:study-progress'

export function loadStudyProgress() {
  try {
    const progress = JSON.parse(localStorage.getItem(storageKey))
    if (
      Number.isInteger(progress?.totalStudySeconds) &&
      progress.totalStudySeconds >= 0 &&
      Array.isArray(progress.learnedConceptIds) &&
      progress.learnedConceptIds.every((id) => typeof id === 'string')
    ) {
      return progress
    }
  } catch {
    // Start with empty progress if storage is unavailable or invalid.
  }

  return { totalStudySeconds: 0, learnedConceptIds: [] }
}

export function saveStudyProgress(progress) {
  localStorage.setItem(storageKey, JSON.stringify(progress))
}
