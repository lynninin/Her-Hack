
export default class ScoreManager {
    constructor() {
        this.reset();
    }

    reset() {
        this.correct = 0;
        this.wrong = 0;
        this.total = 0;
        this.answers = {};
        this.answerHistory = [];
    }

    recordAnswer(question, selectedIndex) {
        const isCorrect =
            selectedIndex === question.correctIndex;

        this.answers[question.id] = selectedIndex;

        this.answerHistory.push({
            questionId: question.id,
            selectedIndex,
            correctIndex: question.correctIndex,
            isCorrect
        });

        this.total++;

        if (isCorrect) {
            this.correct++;
        } else {
            this.wrong++;
        }

        return {
            isCorrect,
            correct: this.correct,
            wrong: this.wrong,
            total: this.total,
            accuracy: this.getAccuracy()
        };
    }

    getAccuracy() {
        if (this.total === 0) return 0;

        return Math.round(
            (this.correct / this.total) * 100
        );
    }

    getAnswers() {
        return { ...this.answers };
    }

    getSummary() {
        return {
            correct: this.correct,
            wrong: this.wrong,
            total: this.total,
            accuracy: this.getAccuracy()
        };
    }
}
