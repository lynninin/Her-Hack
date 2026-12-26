
export default class QuestionManager {
    constructor() {
        this.questions = [];
        this.currentIndex = 0;
    }

    setQuestions(apiQuestions) {
        if (!Array.isArray(apiQuestions) || apiQuestions.length === 0) {
            throw new Error("No questions received from API.");
        }

        this.questions = apiQuestions.map((q, index) => {
            const correctIndex = Number.isInteger(q.correctIndex)
                ? q.correctIndex
                : typeof q.correct_answer === "string"
                    ? ["A", "B", "C", "D"].indexOf(
                        q.correct_answer.toUpperCase()
                    )
                    : q.options.indexOf(q.correct_answer);

            return {
                id: String(q.id ?? index + 1),
                conceptId: q.conceptId,
                prompt: q.prompt ?? q.question,
                options: q.options,
                correctIndex,
                difficulty: q.difficulty ?? "medium",
                optionMisconceptions: q.optionMisconceptions ?? [],
                ...(typeof q.explanation === "string" && q.explanation.trim() ? { explanation: q.explanation } : {})
            };
        });

        this.currentIndex = 0;

        return this.questions;
    }

    getCurrentQuestion() {
        return this.questions[this.currentIndex] ?? null;
    }

    nextQuestion() {
        if (this.currentIndex < this.questions.length - 1) {
            this.currentIndex++;
            return this.getCurrentQuestion();
        }

        this.currentIndex = this.questions.length;
        return null;
    }

    hasQuestions() {
        return this.currentIndex < this.questions.length;
    }

    getProgress() {
        return {
            current: Math.min(this.currentIndex + 1, this.questions.length),
            total: this.questions.length
        };
    }

    getAllQuestions() {
        return [...this.questions];
    }

    reset() {
        this.currentIndex = 0;
    }
}
