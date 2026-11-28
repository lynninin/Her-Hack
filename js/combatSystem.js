
export class CombatSystem {
    constructor() {
        this.maxHP = 100;
        this.damage = 20;
        this.reset();
    }

    reset() {
        this.playerHP = this.maxHP;
        this.enemyHP = this.maxHP;
    }

    playerAttack() {
        this.enemyHP = Math.max(
            0,
            this.enemyHP - this.damage
        );

        return this.getHealth();
    }

    enemyAttack() {
        this.playerHP = Math.max(
            0,
            this.playerHP - this.damage
        );

        return this.getHealth();
    }

    getHealth() {
        return {
            playerHP: this.playerHP,
            enemyHP: this.enemyHP,
            maxHP: this.maxHP
        };
    }

    isPlayerWinner() {
        return this.enemyHP <= 0;
    }

    isGameOver() {
        return this.playerHP <= 0;
    }
}
