
export default class ScoreManager {
    constructor() {
        this.reset();
    }

    reset() {
        this.correct = 0;
        this.wrong = 0;
        this.answers = {};
    }

    recordAnswer(question, selectedIndex, isCorrect) {
        if (!question) {
            throw new Error("Question is required.");
        }

        this.answers[question.id] = selectedIndex;

        if (isCorrect) {
            this.correct++;
        } else {
            this.wrong++;
        }

        return {
            isCorrect,
            correct: this.correct,
            wrong: this.wrong
        };
    }

    getAnswers() {
        return { ...this.answers };
    }

    getTotal() {
        return this.correct + this.wrong;
    }

    getAccuracy() {
        const total = this.getTotal();

        return total === 0
            ? 0
            : Math.round(this.correct / total * 100);
    }
}
