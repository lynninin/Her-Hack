
import {
    extractPdfInfo,
    generateDiagnosisQuiz,
    analyzeQuizResult,
    fileToBase64,
    checkBackend,
    submitAnswer
} from "./api.js";

import GameEngine from "./gameEngine.js";
import QuestionManager from "./questionManage.js";
import ScoreManager from "./scoreManage.js";
import AnimationManager from "./animationManager.js";

const game = new GameEngine();
const questionManager = new QuestionManager();
const scoreManager = new ScoreManager();

const animation = new AnimationManager(
    document.getElementById("arena-image")
);

let concepts = [];
let quizId = null;
let quizQuestions = [];
let attemptId = null;
let answering = false;

const elements = {
    pdfInput: document.getElementById("pdf-input"),
    uploadButton: document.getElementById("upload-btn"),

    startButton: document.getElementById("start-btn"),
    restartButton: document.getElementById("restart-btn"),

    playerHP: document.getElementById("player-health-fill"),
    enemyHP: document.getElementById("enemy-health-fill"),

    playerHPText: document.getElementById("player-hp"),
    enemyHPText: document.getElementById("enemy-hp"),

    questionText: document.getElementById("question"),
    answerButtons: document.getElementById("options-container"),

    gameMessage: document.getElementById("game-message"),
    progress: document.getElementById("progress"),
    questionNumber: document.getElementById("question-number"),

    scoreText: document.getElementById("score"),

    analysisSection: document.getElementById("analysis-section"),
    analysisContent: document.getElementById("analysis-content")
};

function checkElements() {
    const missing = Object.entries(elements)
        .filter(([, value]) => !value)
        .map(([key]) => key);

    if (missing.length) {
        console.error("Missing HTML elements:", missing);
        return false;
    }

    return true;
}

function updateDisplay() {
    const state = game.getGameState();

    elements.playerHP.style.width = `${state.playerHP}%`;
    elements.enemyHP.style.width = `${state.enemyHP}%`;

    elements.playerHPText.textContent = state.playerHP;
    elements.enemyHPText.textContent = state.enemyHP;

    elements.scoreText.textContent =
        `${scoreManager.correct} correct | ${scoreManager.wrong} wrong`;
}

function renderQuestion() {
    const question = questionManager.getCurrentQuestion();

    if (!question) {
        endGame();
        return;
    }

    elements.questionText.textContent = question.prompt;

    const progress = questionManager.getProgress();

    elements.progress.textContent =
        `Question ${progress.current} / ${progress.total}`;

    elements.questionNumber.textContent = progress.current;

    elements.answerButtons.innerHTML = "";

    question.options.forEach((option, index) => {
        const button = document.createElement("button");

        button.textContent = option;
        button.className = "answer-btn";

        button.addEventListener("click", () => {
            handleAnswer(index);
        });

        elements.answerButtons.appendChild(button);
    });
}

function setButtonsDisabled(disabled) {
    elements.answerButtons.querySelectorAll("button")
        .forEach(button => {
            button.disabled = disabled;
        });
}

async function handleAnswer(selectedIndex) {
    if (game.status !== "playing" || answering) return;

    const question = questionManager.getCurrentQuestion();
    if (!question) return;

    answering = true;
    setButtonsDisabled(true);

    try {
        const result = await submitAnswer(
            quizId,
            question.id,
            selectedIndex,
            attemptId
        );

        scoreManager.recordAnswer(
            question,
            selectedIndex,
            result.isCorrect
        );

        if (result.isCorrect) {
            elements.gameMessage.textContent =
                "CORRECT! Player attacks!";

            animation.attack();
            game.correctAnswer();

        } else {
            elements.gameMessage.textContent =
                "WRONG! Enemy attacks!";

            animation.hurt();
            game.wrongAnswer();
        }

        updateDisplay();

        if (game.status === "victory" || game.status === "gameover") {
            await finishGame();
            return;
        }

        setTimeout(async () => {
            game.resetCharacterStates();
            animation.reset();

            const nextQuestion = questionManager.nextQuestion();

            if (nextQuestion) {
                renderQuestion();
            } else {
                await endGame();
            }

            answering = false;
        }, 900);

    } catch (error) {
        console.error(error);

        elements.gameMessage.textContent =
            `Error: ${error.message}`;

        setButtonsDisabled(false);
        answering = false;
    }
}

async function endGame() {
    if (game.status !== "playing") return;

    if (game.combat.playerHP > 0) {
        game.status = "victory";
        game.playerState = "victory";
        game.enemyState = "defeat";

        animation.victory();

        await finishGame();

    } else {
        game.status = "gameover";
        game.playerState = "defeat";
        game.enemyState = "victory";

        animation.defeat();

        await finishGame();
    }
}

async function finishGame() {
    answering = true;
    setButtonsDisabled(true);

    if (game.status === "victory") {
        elements.gameMessage.textContent =
            "PLAYER WINS! YOU DEFEATED THE ENEMY!";

    } else {
        elements.gameMessage.textContent =
            "GAME OVER! THE ENEMY WINS!";
    }

    elements.questionText.textContent = "Battle finished!";
    elements.answerButtons.innerHTML = "";

    elements.restartButton.hidden = false;

    await showAnalysis();
}

async function showAnalysis() {
    elements.analysisSection.hidden = false;

    elements.analysisContent.textContent =
        "Generating your learning analysis...";

    try {
        const analysis = await analyzeQuizResult(
            quizId,
            concepts,
            quizQuestions,
            scoreManager.getAnswers()
        );

        elements.analysisContent.innerHTML = "";

        const summary = document.createElement("p");
        summary.textContent = analysis.diagnosis?.summary || "";

        const accuracy = document.createElement("p");

        accuracy.textContent =
            `Accuracy: ${analysis.accuracy?.accuracyPercent ?? 0}%`;

        const mistakes = document.createElement("div");

        (analysis.diagnosis?.diagnoses || []).forEach(item => {
            const paragraph = document.createElement("p");

            paragraph.textContent =
                `${item.whyWrong} Tip: ${item.howToFix}`;

            mistakes.appendChild(paragraph);
        });

        elements.analysisContent.append(
            summary,
            accuracy,
            mistakes
        );

    } catch (error) {
        console.error(error);

        elements.analysisContent.textContent =
            "Unable to generate AI analysis.";
    }
}

async function handleUpload() {
    const file = elements.pdfInput.files[0];

    if (!file || file.type !== "application/pdf") {
        alert("Please select a PDF file.");
        return;
    }

    elements.uploadButton.disabled = true;
    elements.startButton.disabled = true;

    elements.gameMessage.textContent =
        "Extracting knowledge points...";

    try {
        const base64 = await fileToBase64(file);
        const extracted = await extractPdfInfo(base64);

        concepts = extracted.concepts;

        elements.gameMessage.textContent =
            "Generating quiz questions...";

        const quiz = await generateDiagnosisQuiz(concepts);

        quizId = quiz.quizId;
        quizQuestions = quiz.questions;

        questionManager.setQuestions(quizQuestions);

        elements.gameMessage.textContent =
            "Quiz ready! Press START GAME.";

        elements.questionText.textContent =
            "Press START GAME to begin!";

        elements.startButton.disabled = false;

    } catch (error) {
        console.error(error);

        elements.gameMessage.textContent =
            `Error: ${error.message}`;

    } finally {
        elements.uploadButton.disabled = false;
    }
}

function startGame() {
    if (!quizQuestions.length) return;

    scoreManager.reset();
    questionManager.reset();

    game.startGame();

    attemptId = crypto.randomUUID();
    answering = false;

    elements.startButton.disabled = true;
    elements.restartButton.hidden = true;

    elements.analysisSection.hidden = true;
    elements.analysisContent.innerHTML = "";

    elements.gameMessage.textContent = "FIGHT!";

    animation.reset();

    updateDisplay();
    renderQuestion();
}

function restartGame() {
    startGame();
}

if (checkElements()) {
    elements.uploadButton.addEventListener("click", handleUpload);
    elements.startButton.addEventListener("click", startGame);
    elements.restartButton.addEventListener("click", restartGame);

    elements.startButton.disabled = true;
    elements.restartButton.hidden = true;

    updateDisplay();

    checkBackend()
        .then(() => {
            console.log("Backend connected!");
        })
        .catch(error => {
            console.error("Backend connection failed:", error);
        });
}
