
export default class QuestionManager {
    constructor() {
        this.questions = [];
        this.currentIndex = 0;
    }

    // Receive questions from API and normalize their format
    setQuestions(apiQuestions) {
        if (!Array.isArray(apiQuestions) || apiQuestions.length === 0) {
            throw new Error("No questions received from API");
        }

        this.questions = apiQuestions.map((q, index) => {
            if (!Array.isArray(q.options) || q.options.length === 0) {
                throw new Error(`Question ${index + 1} has invalid options`);
            }

            let correctIndex;

            if (Number.isInteger(q.correctIndex)) {
                correctIndex = q.correctIndex;
            } else if (typeof q.correct_answer === "string") {
                const answer = q.correct_answer.trim().toUpperCase();

                if (["A", "B", "C", "D"].includes(answer)) {
                    correctIndex = ["A", "B", "C", "D"].indexOf(answer);
                } else {
                    correctIndex = q.options.findIndex(
                        option =>
                            String(option).trim().toLowerCase() ===
                            q.correct_answer.trim().toLowerCase()
                    );
                }
            }

            if (
                !Number.isInteger(correctIndex) ||
                correctIndex < 0 ||
                correctIndex >= q.options.length
            ) {
                throw new Error(
                    `Question ${index + 1} has an invalid correct answer`
                );
            }

            return {
                id: String(q.id ?? index + 1),
                conceptId: q.conceptId ?? null,
                prompt: q.prompt ?? q.question ?? "",
                options: q.options,
                correctIndex,
                difficulty: q.difficulty ?? "medium",
                optionMisconceptions: q.optionMisconceptions ?? []
            };
        });

        this.currentIndex = 0;

        return this.questions;
    }

    // Get current question
    getCurrentQuestion() {
        return this.questions[this.currentIndex] ?? null;
    }

    // Check whether the selected answer is correct
    checkAnswer(selectedAnswer) {
        const question = this.getCurrentQuestion();

        if (!question) {
            return false;
        }

        return selectedAnswer === question.correctIndex;
    }

    // Move to next question
    nextQuestion() {
        if (this.currentIndex < this.questions.length - 1) {
            this.currentIndex++;
            return this.getCurrentQuestion();
        }
    // All questions have been completed
        this.currentIndex = this.questions.length;
        return null;
    }

    // Check whether questions are available
    hasQuestions() {
        return this.currentIndex < this.questions.length;
    }

    // Get question progress
    getProgress() {
        return {
            current: this.questions.length > 0
                ? this.currentIndex + 1
                : 0,
            total: this.questions.length
        };
    }

    // Get all questions
    getAllQuestions() {
        return [...this.questions];
    }

    // Reset question progress
    reset() {
        this.currentIndex = 0;
    }
}
