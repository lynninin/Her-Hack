
export default class CombatSystem {
    constructor() {
        this.maxHP = 100;
        this.playerHP = 100;
        this.enemyHP = 100;
        this.damage = 20;
    }

    playerAttack() {
        this.enemyHP = Math.max(
            0,
            this.enemyHP - this.damage
        );

        return this.enemyHP;
    }

    enemyAttack() {
        this.playerHP = Math.max(
            0,
            this.playerHP - this.damage
        );

        return this.playerHP;
    }

    isPlayerWinner() {
        return this.enemyHP === 0;
    }

    isGameOver() {
        return this.playerHP === 0;
    }

    reset() {
        this.playerHP = this.maxHP;
        this.enemyHP = this.maxHP;
    }

    getStatus() {
        return {
            playerHP: this.playerHP,
            enemyHP: this.enemyHP,
            playerPercent: this.playerHP / this.maxHP * 100,
            enemyPercent: this.enemyHP / this.maxHP * 100,
            winner: this.isPlayerWinner(),
            gameOver: this.isGameOver()
        };
    }
}
