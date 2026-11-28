
import { CombatSystem } from "./combatSystem.js";
import { QuestionManager } from "./questionManage.js";
import { ScoreManager } from "./scoreManage.js";

export class GameEngine {
    constructor(questions = []) {
        this.combat = new CombatSystem();

        this.questionManager =
            new QuestionManager(questions);

        this.scoreManager = new ScoreManager();

        this.status = "playing";

        this.characterImages = {
            standing: "assets/standing.png",
            attacking: "assets/attacking.png",
            hurt: "assets/hurt.png",
            victory: "assets/victory.png",
            defeat: "assets/defeat.png"
        };

        this.images = {};

        this.playerState = "standing";
        this.enemyState = "standing";
    }

    async loadImages() {
        const entries = Object.entries(
            this.characterImages
        );

        await Promise.all(
            entries.map(([name, src]) => {
                return new Promise(resolve => {
                    const img = new Image();

                    img.onload = () => {
                        this.images[name] = img;
                        resolve();
                    };

                    img.onerror = () => {
                        console.warn(
                            `Could not load image: ${src}`
                        );
                        resolve();
                    };

                    img.src = src;
                });
            })
        );
    }

    async startGame() {
        this.combat.reset();
        this.questionManager.reset();
        this.scoreManager.reset();

        this.status = "playing";

        this.playerState = "standing";
        this.enemyState = "standing";

        await this.loadImages();

        if (!this.questionManager.hasMoreQuestions()) {
            throw new Error("No questions available");
        }

        return this.getGameInfo();
    }

    getCurrentQuestion() {
        if (this.status !== "playing") return null;

        return this.questionManager.getCurrentQuestion();
    }

    submitAnswer(selectedIndex) {
        if (this.status !== "playing") return null;

        const question =
            this.questionManager.getCurrentQuestion();

        if (!question) return null;

        if (
            !Number.isInteger(selectedIndex) ||
            selectedIndex < 0 ||
            selectedIndex >= question.options.length
        ) {
            return null;
        }

        const isCorrect =
            this.questionManager.checkAnswer(selectedIndex);

        this.scoreManager.recordAnswer(
            question.id,
            selectedIndex,
            isCorrect
        );

        if (isCorrect) {
            this.combat.playerAttack();

            this.playerState = "attacking";
            this.enemyState = "hurt";
        } else {
            this.combat.enemyAttack();

            this.playerState = "hurt";
            this.enemyState = "attacking";
        }

        // Check victory conditions first.
        if (this.combat.isPlayerWinner()) {
            this.status = "win";

            this.playerState = "victory";
            this.enemyState = "defeat";
        } else if (this.combat.isGameOver()) {
            this.status = "gameover";

            this.playerState = "defeat";
            this.enemyState = "victory";
        }

        const result = {
            isCorrect,
            correctIndex: question.correctIndex,
            health: this.combat.getHealth(),
            score: this.scoreManager.getScore(),
            status: this.status,
            playerState: this.playerState,
            enemyState: this.enemyState
        };

        // Advance only if the battle is still active.
        if (this.status === "playing") {
            this.questionManager.nextQuestion();

            if (!this.questionManager.hasMoreQuestions()) {
                this.status = "questionsFinished";
                result.status = "questionsFinished";
            }
        }

        return result;
    }

    getImage(state) {
        return this.images[state] || null;
    }

    getAnswers() {
        return this.scoreManager.getAnswers();
    }

    getGameInfo() {
        return {
            status: this.status,
            health: this.combat.getHealth(),
            score: this.scoreManager.getScore(),
            question: this.getCurrentQuestion(),
            progress: this.questionManager.getProgress(),
            playerState: this.playerState,
            enemyState: this.enemyState
        };
    }

    async reset() {
        return this.startGame();
    }

    isGameOver() {
        return this.status !== "playing";
    }
}
