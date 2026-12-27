
/**
 * Grades one question.
 */
export function gradeOneQuestion(question, chosenIndex) {
  if (!question || !Array.isArray(question.options)) {
    throw new Error("Invalid question");
  }

  const hasValidChoice =
    Number.isInteger(chosenIndex) &&
    chosenIndex >= 0 &&
    chosenIndex < question.options.length;

  const isCorrect =
    hasValidChoice &&
    chosenIndex === question.correctIndex;

  const chosenAnswer = hasValidChoice
    ? question.options[chosenIndex]
    : null;

  const correctAnswer =
    question.options[question.correctIndex] ?? null;

  return {
    questionId: question.id,
    conceptId: question.conceptId ?? null,
    prompt: question.prompt,

    chosenIndex: hasValidChoice ? chosenIndex : null,
    chosenAnswer,

    correctIndex: question.correctIndex,
    correctAnswer,

    isCorrect,

    revealedMisconception:
      !isCorrect &&
      hasValidChoice &&
      Array.isArray(question.optionMisconceptions)
        ? question.optionMisconceptions[chosenIndex] || null
        : null,

    explanation: question.explanation || null
  };
}

/**
 * Grades an entire quiz.
 */
export function gradeQuizAnswers({ questions, answers }) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error("questions array is required");
  }

  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    throw new Error("answers object is required");
  }

  const results = questions.map(q =>
    gradeOneQuestion(q, answers[q.id])
  );

  const correctCount = results.filter(r => r.isCorrect).length;

  const mistakes = results
    .filter(r => !r.isCorrect)
    .map(r => ({
      questionId: r.questionId,
      conceptId: r.conceptId,
      question: r.prompt,
      correctAnswer: r.correctAnswer,
      wrongAnswer: r.chosenAnswer ?? "No answer selected",
      revealedMisconception: r.revealedMisconception,
      explanation: r.explanation
    }));

  return {
    correctCount,
    totalQuestions: questions.length,
    accuracyPercent: Math.round(
      (correctCount / questions.length) * 100
    ),
    results,
    mistakes
  };
}
