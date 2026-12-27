// Quiz answers are the source of truth for combat. No floating-point damage
// accumulation and no early victory merely because the player is still alive.
export function battleOutcome(result) {
    const {correct, answered, total} = result;
    if (!total || answered < total) return "incomplete";
    const wrong = answered - correct;
    return correct > wrong ? "victory" : correct < wrong ? "gameover" : "draw";
}

export default class GameEngine {
    constructor() {
        this.maxHP = 100;
        this.resetGame();
    }

    resetGame() {
        this.combat = { playerHP: this.maxHP, enemyHP: this.maxHP };
        this.status = "ready";
        this.playerState = "standing";
        this.enemyState = "standing";
    }

    startGame() {
        this.resetGame();
        this.status = "playing";
    }

    syncResult(result) {
        const {total, answered, correct} = result;
        const wrong = answered - correct;
        // Proportional HP derived from counts, not accumulated damage.
        this.combat.playerHP = total ? this.maxHP * (total - wrong) / total : this.maxHP;
        this.combat.enemyHP = total ? this.maxHP * (total - correct) / total : this.maxHP;
    }

    answer(result, isCorrect) {
        if (this.status !== "playing") return;
        this.syncResult(result);
        this.playerState = isCorrect ? "attacking" : "hurt";
        this.enemyState = isCorrect ? "hurt" : "attacking";
        // Only finish once the quiz is complete; every question counts.
    }

    finish(result) {
        this.syncResult(result);
        this.status = battleOutcome(result);
        this.playerState = this.status === "victory" ? "victory" : this.status === "gameover" ? "defeat" : "standing";
        this.enemyState = this.status === "victory" ? "defeat" : this.status === "gameover" ? "victory" : "standing";
        return this.status;
    }

    resetCharacterStates() {
        if (this.status !== "playing") return;
        this.playerState = "standing";
        this.enemyState = "standing";
    }

    getGameState() {
        return {
            playerHP: this.combat.playerHP,
            enemyHP: this.combat.enemyHP,
            playerState: this.playerState,
            enemyState: this.enemyState,
            status: this.status
        };
    }
}
