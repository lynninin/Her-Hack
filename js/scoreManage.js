
export class ScoreManager {
    constructor() {
        this.reset();
    }

    reset() {
        this.correctAnswers = 0;
        this.wrongAnswers = 0;
        this.totalAnswered = 0;
        this.answers = {};
    }

    recordAnswer(questionId, selectedIndex, isCorrect) {
        this.totalAnswered++;

        if (isCorrect) {
            this.correctAnswers++;
        } else {
            this.wrongAnswers++;
        }

        this.answers[questionId] = selectedIndex;
    }

    getScore() {
        return {
            correct: this.correctAnswers,
            wrong: this.wrongAnswers,
            total: this.totalAnswered,
            accuracy: this.getAccuracy()
        };
    }

    getAccuracy() {
        if (this.totalAnswered === 0) return 0;

        return Math.round(
            this.correctAnswers /
            this.totalAnswered * 100
        );
    }

    getAnswers() {
        return { ...this.answers };
    }

    reset() {
        this.correctAnswers = 0;
        this.wrongAnswers = 0;
        this.totalAnswered = 0;
        this.answers = {};
    }
}
