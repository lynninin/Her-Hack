
export default class GameEngine {
    constructor() {
        this.maxHP = 100;
        this.damage = 20;
        this.resetGame();
    }

    resetGame() {
        this.combat = {
            playerHP: this.maxHP,
            enemyHP: this.maxHP
        };

        this.status = "ready";
        this.playerState = "standing";
        this.enemyState = "standing";
    }

    startGame() {
        this.resetGame();
        this.status = "playing";
    }

    correctAnswer() {
        if (this.status !== "playing") return;

        this.enemyState = "hurt";

        this.combat.enemyHP = Math.max(
            0,
            this.combat.enemyHP - this.damage
        );

        if (this.combat.enemyHP <= 0) {
            this.status = "victory";
            this.playerState = "victory";
            this.enemyState = "defeat";
        }
    }

    wrongAnswer() {
        if (this.status !== "playing") return;

        this.playerState = "hurt";

        this.combat.playerHP = Math.max(
            0,
            this.combat.playerHP - this.damage
        );

        if (this.combat.playerHP <= 0) {
            this.status = "gameover";
            this.playerState = "defeat";
            this.enemyState = "victory";
        }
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
