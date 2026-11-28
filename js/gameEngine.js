
import CombatSystem from "./combatSystem.js";

export default class GameEngine {
    constructor() {
        this.combat = new CombatSystem();

        this.status = "waiting";

        this.playerState = "standing";
        this.enemyState = "standing";

        this.characterImages = {
            standing: "assets/standing.png",
            attacking: "assets/attacking.png",
            hurt: "assets/hurt.png",
            victory: "assets/victory.png",
            defeat: "assets/defeat.png"
        };

        this.images = {};

        this.loadImages();
    }

    // Load all five character images
    loadImages() {
        Object.entries(this.characterImages).forEach(
            ([state, path]) => {
                const img = new Image();

                img.src = path;

                img.onload = () => {
                    console.log(`${state} image loaded`);
                };

                img.onerror = () => {
                    console.error(`Cannot load image: ${path}`);
                };

                this.images[state] = img;
            }
        );
    }

    startGame() {
        this.combat.reset();

        this.status = "playing";

        this.playerState = "standing";
        this.enemyState = "standing";

        return this.getGameState();
    }

    // Called when the player answers correctly
    correctAnswer() {
        if (this.status !== "playing") return null;

        this.playerState = "attacking";
        this.enemyState = "hurt";

        this.combat.playerAttack();

        this.checkWinner();

        return this.getGameState();
    }

    // Called when the player answers incorrectly
    wrongAnswer() {
        if (this.status !== "playing") return null;

        this.enemyState = "attacking";
        this.playerState = "hurt";

        this.combat.enemyAttack();

        this.checkWinner();

        return this.getGameState();
    }

    checkWinner() {
        if (this.combat.isPlayerWinner()) {
            this.status = "victory";

            this.playerState = "victory";
            this.enemyState = "defeat";

        } else if (this.combat.isGameOver()) {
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

    getPlayerImage() {
        return this.images[this.playerState];
    }

    getEnemyImage() {
        return this.images[this.enemyState];
    }

    getGameState() {
        return {
            status: this.status,

            playerHP: this.combat.playerHP,
            enemyHP: this.combat.enemyHP,

            playerState: this.playerState,
            enemyState: this.enemyState,

            playerImage: this.getPlayerImage(),
            enemyImage: this.getEnemyImage(),

            isWinner: this.combat.isPlayerWinner(),
            isGameOver: this.combat.isGameOver()
        };
    }

    resetGame() {
        this.combat.reset();

        this.status = "waiting";

        this.playerState = "standing";
        this.enemyState = "standing";

        return this.getGameState();
    }
}
