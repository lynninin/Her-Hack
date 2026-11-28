
export class QuestionManager {
    constructor(questions = []) {
        this.questions = questions;
        this.currentIndex = 0;
    }

    setQuestions(questions) {
        if (!Array.isArray(questions)) {
            throw new Error("Questions must be an array");
        }

        this.questions = questions;
        this.currentIndex = 0;
    }

    getCurrentQuestion() {
        return this.questions[this.currentIndex] || null;
    }

    checkAnswer(selectedIndex) {
        const question = this.getCurrentQuestion();

        if (!question) return false;

        return selectedIndex === question.correctIndex;
    }

    nextQuestion() {
        if (this.currentIndex < this.questions.length) {
            this.currentIndex++;
        }

        return this.getCurrentQuestion();
    }

    hasMoreQuestions() {
        return this.currentIndex < this.questions.length;
    }

    getProgress() {
        return {
            current: Math.min(
                this.currentIndex + 1,
                this.questions.length
            ),
            total: this.questions.length
        };
    }

    reset() {
        this.currentIndex = 0;
    }
}
