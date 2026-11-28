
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

const game = new GameEngine();
const questionManager = new QuestionManager();
const scoreManager = new ScoreManager();

let concepts = [];
let quizId = null;
let quizQuestions = [];

const elements = {
    pdfInput: document.getElementById("pdfInput"),
    uploadButton: document.getElementById("uploadButton"),

    startButton: document.getElementById("startButton"),
    restartButton: document.getElementById("restartButton"),

    playerImage: document.getElementById("playerImage"),
    enemyImage: document.getElementById("enemyImage"),

    playerHP: document.getElementById("playerHP"),
    enemyHP: document.getElementById("enemyHP"),

    playerHPText: document.getElementById("playerHPText"),
    enemyHPText: document.getElementById("enemyHPText"),

    questionText: document.getElementById("questionText"),
    answerButtons: document.getElementById("answerButtons"),

    gameMessage: document.getElementById("gameMessage"),
    questionProgress: document.getElementById("questionProgress"),
    scoreText: document.getElementById("scoreText"),

    analysisResult: document.getElementById("analysisResult")
};

// Check required HTML elements
function checkElements() {
    const missing = Object.entries(elements)
        .filter(([key, value]) => !value)
        .map(([key]) => key);

    if (missing.length) {
        console.error("Missing HTML elements:", missing);
        return false;
    }

    return true;
}

function updateDisplay() {
    const state = game.getGameState();

    elements.playerHP.style.width =
        `${state.playerHP}%`;

    elements.enemyHP.style.width =
        `${state.enemyHP}%`;

    elements.playerHPText.textContent =
        `${state.playerHP} / 100`;

    elements.enemyHPText.textContent =
        `${state.enemyHP} / 100`;

    if (state.playerImage) {
        elements.playerImage.src =
            state.playerImage.src;
    }

    if (state.enemyImage) {
        elements.enemyImage.src =
            state.enemyImage.src;
    }

    elements.scoreText.textContent =
        `Correct: ${scoreManager.correct} | Wrong: ${scoreManager.wrong}`;
}

function renderQuestion() {
    const question = questionManager.getCurrentQuestion();

    if (!question) {
    if (game.combat.playerHP > 0) {
        game.status = "victory";
        game.playerState = "victory";
        game.enemyState = "defeat";
    } else {
        game.status = "gameover";
        game.playerState = "defeat";
        game.enemyState = "victory";
    }

    finishGame();
    updateDisplay();
    return;
    }

    elements.questionText.textContent =
        question.prompt;

    const progress = questionManager.getProgress();

    elements.questionProgress.textContent =
        `Question ${progress.current} / ${progress.total}`;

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

function setAnswerButtonsDisabled(disabled) {
    const buttons =
        elements.answerButtons.querySelectorAll("button");

    buttons.forEach(button => {
        button.disabled = disabled;
    });
}

function handleAnswer(selectedIndex) {
    if (game.status !== "playing") return;

    const question = questionManager.getCurrentQuestion();

    if (!question) return;

    setAnswerButtonsDisabled(true);

    const result = scoreManager.recordAnswer(
        question,
        selectedIndex
    );

    if (result.isCorrect) {
        elements.gameMessage.textContent =
            "CORRECT! Player attacks!";

        game.correctAnswer();

    } else {
        elements.gameMessage.textContent =
            "WRONG! Enemy attacks!";

        game.wrongAnswer();
    }

    updateDisplay();

    const state = game.getGameState();

    if (state.status === "victory") {
        finishGame();
        return;
    }

    if (state.status === "gameover") {
        finishGame();
        return;
    }

    // Move to the next question after the animation
    setTimeout(() => {
        game.resetCharacterStates();
        updateDisplay();

        const nextQuestion = questionManager.nextQuestion();

        if (nextQuestion) {
            renderQuestion();
        } else {
            endGame();
        }
    }, 900);
}

async function finishGame() {
    setAnswerButtonsDisabled(true);

    const state = game.getGameState();

    if (state.status === "victory") {
        elements.gameMessage.textContent =
            "PLAYER WINS! YOU DEFEATED THE ENEMY!";

    } else {
        elements.gameMessage.textContent =
            "GAME OVER! THE ENEMY WINS!";
    }

    elements.questionText.textContent =
        "Battle finished!";

    elements.answerButtons.innerHTML = "";

    elements.restartButton.hidden = false;

    await showAnalysis();
}

async function showAnalysis() {
    elements.analysisResult.textContent =
        "Generating your learning analysis...";

    try {
        const analysis = await analyzeQuizResult(
            quizId,
            concepts,
            quizQuestions,
            scoreManager.getAnswers()
        );

        elements.analysisResult.innerHTML = "";

        const heading = document.createElement("h3");
        heading.textContent = "AI Learning Analysis";

        const summary = document.createElement("p");
        summary.textContent = analysis.summary || "";

        const accuracy = document.createElement("p");
        accuracy.textContent =
            `Accuracy: ${analysis.overallPercent ?? 0}%`;

        const focus = document.createElement("div");

        (analysis.focusAreas || []).forEach(area => {
            const item = document.createElement("p");

            item.textContent =
                `${area.title}: ${area.howToFix || area.suspectedMisconception || ""}`;

            focus.appendChild(item);
        });

        const steps = document.createElement("ul");

        (analysis.nextSteps || []).forEach(step => {
            const li = document.createElement("li");
            li.textContent = step;
            steps.appendChild(li);
        });

        elements.analysisResult.append(
            heading,
            summary,
            accuracy,
            focus,
            steps
        );

    } catch (error) {
        console.error(error);

        elements.analysisResult.textContent =
            "Unable to generate AI analysis. Please try again later.";
    }
}

// Upload PDF and generate questions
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
    elements.gameMessage.textContent =
        "Extracting knowledge points...";

    try {
        const base64 = await fileToBase64(file);

        const extracted = await extractPdfInfo(base64);

        concepts = extracted.concepts;

        elements.gameMessage.textContent =
            "Generating quiz questions...";

        const quizData =
            await generateDiagnosisQuiz(concepts);

        quizId = quizData.quizId;

        quizQuestions = quizData.questions;

        questionManager.setQuestions(quizQuestions);

        elements.gameMessage.textContent =
            "Quiz ready! Press START GAME.";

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
    if (!quizQuestions.length) {
        alert("Please upload a PDF and generate questions first.");
        return;
    }

    scoreManager.reset();
    questionManager.reset();

    game.startGame();

    elements.startButton.disabled = true;
    elements.restartButton.hidden = true;

    elements.analysisResult.textContent = "";

    elements.gameMessage.textContent =
        "FIGHT!";

    updateDisplay();
    renderQuestion();
}

function restartGame() {
    scoreManager.reset();
    questionManager.reset();

    game.resetGame();

    elements.restartButton.hidden = true;
    elements.startButton.disabled = false;

    elements.gameMessage.textContent =
        "Ready for another battle!";

    elements.analysisResult.textContent = "";

    updateDisplay();
    renderQuestion();
}

// Event listeners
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

    updateDisplay();

    checkBackend()
        .then(() => {
            console.log("Backend connected!");
        })
        .catch(() => {
            console.log("Backend not available yet.");
        });
}
