
import {
    extractPdfInfo,
    generateDiagnosisQuiz,
    analyzeQuizResult,
    fileToBase64,
    checkBackend
} from "./api.js";

import GameEngine from "./gameEngine.js";
import QuestionManager from "./questionManage.js";
import ScoreManager from "./scoreManage.js";

// ==================================
// INITIALIZE
// ==================================

const game = new GameEngine();
const questionManager = new QuestionManager();
const scoreManager = new ScoreManager();

let concepts = [];
let quizId = null;
let quizQuestions = [];
let attemptAnswers = {};

// ==================================
// HTML ELEMENTS
// ==================================

const elements = {
    pdfInput: document.getElementById("pdf-input"),
    uploadButton: document.getElementById("upload-btn"),

    startButton: document.getElementById("start-btn"),
    restartButton: document.getElementById("restart-btn"),

    arenaImage: document.getElementById("arena-image"),

    playerHP: document.getElementById("player-hp"),
    enemyHP: document.getElementById("enemy-hp"),

    playerHealthFill: document.getElementById("player-health-fill"),
    enemyHealthFill: document.getElementById("enemy-health-fill"),

    questionText: document.getElementById("question"),
    answerButtons: document.getElementById("options-container"),

    gameMessage: document.getElementById("game-message"),
    questionProgress: document.getElementById("progress"),
    questionNumber: document.getElementById("question-number"),

    scoreText: document.getElementById("score"),

    uploadMessage: document.getElementById("upload-message"),

    analysisSection: document.getElementById("analysis-section"),
    analysisContent: document.getElementById("analysis-content")
};

// ==================================
// CHECK HTML ELEMENTS
// ==================================

function checkElements() {
    const missing = Object.entries(elements)
        .filter(([key, value]) => !value)
        .map(([key]) => key);

    if (missing.length > 0) {
        console.error("Missing HTML elements:", missing);
        return false;
    }

    return true;
}

// ==================================
// ONE COMPLETE ARENA IMAGE
// ==================================

const arenaImages = {
    standing: "assets/standing.png",
    attacking: "assets/attacking.png",
    hurt: "assets/hurt.png",
    victory: "assets/victory.png",
    defeat: "assets/defeat.png"
};

function updateArena(state = "standing") {
    const imagePath = arenaImages[state] || arenaImages.standing;

    if (elements.arenaImage.getAttribute("src") !== imagePath) {
        elements.arenaImage.src = imagePath;
    }
}

// ==================================
// UPDATE DISPLAY
// ==================================

function updateDisplay() {
    const state = game.getGameState();

    elements.playerHealthFill.style.width =
        `${state.playerHP}%`;

    elements.enemyHealthFill.style.width =
        `${state.enemyHP}%`;

    elements.playerHP.textContent = state.playerHP;
    elements.enemyHP.textContent = state.enemyHP;

    elements.scoreText.textContent =
        `${scoreManager.correct} correct | ${scoreManager.wrong} wrong`;
}

// ==================================
// RENDER QUESTION
// ==================================

function renderQuestion() {
    const question = questionManager.getCurrentQuestion();

    // No more questions: player wins if still alive
    if (!question) {
        endGame();
        return;
    }

    elements.questionText.textContent = question.prompt;

    const progress = questionManager.getProgress();

    elements.questionProgress.textContent =
        `Question ${progress.current} / ${progress.total}`;

    elements.questionNumber.textContent =
        `${progress.current}`;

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

// ==================================
// DISABLE ANSWER BUTTONS
// ==================================

function setAnswerButtonsDisabled(disabled) {
    elements.answerButtons
        .querySelectorAll("button")
        .forEach(button => {
            button.disabled = disabled;
        });
}

// ==================================
// HANDLE ANSWER
// ==================================

async function handleAnswer(selectedIndex) {
    if (game.status !== "playing") return;

    const question = questionManager.getCurrentQuestion();

    if (!question) return;

    setAnswerButtonsDisabled(true);

    // Record answer for final analysis
    attemptAnswers[question.id] = selectedIndex;

    const result = scoreManager.recordAnswer(
        question,
        selectedIndex
    );

    if (result.isCorrect) {
        elements.gameMessage.textContent =
            "CORRECT! PLAYER ATTACKS!";

        game.correctAnswer();

        updateArena("attacking");

    } else {
        elements.gameMessage.textContent =
            "WRONG! PLAYER GETS HURT!";

        game.wrongAnswer();

        updateArena("hurt");
    }

    updateDisplay();

    const state = game.getGameState();

    // Check whether the player has lost
    if (state.status === "gameover" || state.playerHP <= 0) {
        game.status = "gameover";
        endGame();
        return;
    }

    // Wait for the battle animation
    setTimeout(() => {

        if (game.status !== "playing") return;

        updateArena("standing");

        game.resetCharacterStates();

        // Move to the next question
        const nextQuestion = questionManager.nextQuestion();

        if (nextQuestion) {
            renderQuestion();
        } else {
            // All questions completed and player is alive
            endGame();
        }

        updateDisplay();

    }, 900);
}

// ==================================
// END GAME
// ==================================

async function endGame() {
    setAnswerButtonsDisabled(true);

    const state = game.getGameState();

    if (state.playerHP > 0) {
        game.status = "victory";
        updateArena("victory");

        elements.gameMessage.textContent =
            "PLAYER WINS! YOU DEFEATED THE ENEMY!";

    } else {
        game.status = "gameover";
        updateArena("defeat");

        elements.gameMessage.textContent =
            "GAME OVER! THE ENEMY WINS!";
    }

    elements.questionText.textContent =
        "Battle finished!";

    elements.answerButtons.innerHTML = "";

    elements.restartButton.hidden = false;

    elements.analysisSection.hidden = false;

    await showAnalysis();
}

// ==================================
// AI LEARNING ANALYSIS
// ==================================

async function showAnalysis() {
    elements.analysisContent.textContent =
        "Generating your learning analysis...";

    try {
        const analysis = await analyzeQuizResult(
            quizId,
            concepts,
            quizQuestions,
            attemptAnswers
        );

        elements.analysisContent.innerHTML = "";

        const accuracyData = analysis.accuracy || {};

        const diagnosis = analysis.diagnosis || {};

        const heading = document.createElement("h4");
        heading.textContent = "Learning Summary";

        const summary = document.createElement("p");
        summary.textContent =
            diagnosis.summary || "Keep practising!";

        const accuracy = document.createElement("p");
        accuracy.textContent =
            `Accuracy: ${accuracyData.accuracyPercent ?? 0}%`;

        elements.analysisContent.append(
            heading,
            summary,
            accuracy
        );

        (diagnosis.diagnoses || []).forEach(item => {
            const section = document.createElement("div");

            const title = document.createElement("h4");
            title.textContent =
                `Question ${item.questionId}`;

            const whyWrong = document.createElement("p");
            whyWrong.textContent =
                `Why wrong: ${item.whyWrong || ""}`;

            const howToFix = document.createElement("p");
            howToFix.textContent =
                `How to improve: ${item.howToFix || ""}`;

            section.append(title, whyWrong, howToFix);

            elements.analysisContent.appendChild(section);
        });

    } catch (error) {
        console.error("Analysis error:", error);

        elements.analysisContent.textContent =
            "Unable to generate AI analysis. Please try again later.";
    }
}

// ==================================
// UPLOAD PDF
// ==================================

async function handleUpload() {
    const file = elements.pdfInput.files[0];

    if (!file) {
        alert("Please upload a PDF first.");
        return;
    }

    if (file.type !== "application/pdf") {
        alert("Please select a PDF file.");
        return;
    }

    elements.uploadButton.disabled = true;

    elements.uploadMessage.textContent =
        "Extracting knowledge points...";

    try {
        const base64 = await fileToBase64(file);

        const extracted = await extractPdfInfo(base64);

        concepts = extracted.concepts;

        elements.uploadMessage.textContent =
            "Generating quiz questions...";

        const quizData = await generateDiagnosisQuiz(concepts);

        quizId = quizData.quizId;
        quizQuestions = quizData.questions;

        questionManager.setQuestions(quizQuestions);

        elements.uploadMessage.textContent =
            "Quiz ready! Press START GAME.";

        elements.gameMessage.textContent =
            "Ready to fight!";

        elements.startButton.disabled = false;

    } catch (error) {
        console.error("Upload error:", error);

        elements.uploadMessage.textContent =
            `Error: ${error.message}`;

    } finally {
        elements.uploadButton.disabled = false;
    }
}

// ==================================
// START GAME
// ==================================

function startGame() {
    if (!quizQuestions.length) {
        alert("Please upload a PDF first.");
        return;
    }

    scoreManager.reset();
    questionManager.reset();

    attemptAnswers = {};

    game.startGame();

    elements.startButton.disabled = true;
    elements.restartButton.hidden = true;

    elements.analysisSection.hidden = true;
    elements.analysisContent.innerHTML = "";

    elements.gameMessage.textContent = "FIGHT!";

    updateArena("standing");

    updateDisplay();

    renderQuestion();
}

// ==================================
// RESTART GAME
// ==================================

function restartGame() {
    scoreManager.reset();
    questionManager.reset();

    attemptAnswers = {};

    game.resetGame();

    elements.restartButton.hidden = true;
    elements.startButton.disabled = false;

    elements.analysisSection.hidden = true;
    elements.analysisContent.innerHTML = "";

    elements.gameMessage.textContent =
        "Ready for another battle!";

    elements.questionText.textContent =
        "Press START GAME to begin!";

    elements.questionProgress.textContent =
        `Question 0 / ${quizQuestions.length}`;

    elements.questionNumber.textContent = "0";

    elements.answerButtons.innerHTML = "";

    updateArena("standing");

    updateDisplay();
}

// ==================================
// EVENT LISTENERS
// ==================================

if (checkElements()) {

    elements.uploadButton.addEventListener(
        "click",
        handleUpload
    );

    elements.startButton.addEventListener(
        "click",
        startGame
    );

    elements.restartButton.addEventListener(
        "click",
        restartGame
    );

    elements.startButton.disabled = true;
    elements.restartButton.hidden = true;

    elements.analysisSection.hidden = true;

    updateArena("standing");
    updateDisplay();

    checkBackend()
        .then(() => {
            console.log("Backend connected!");
        })
        .catch(error => {
            console.error("Backend connection failed:", error);
        });
}
