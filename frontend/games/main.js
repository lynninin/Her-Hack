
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
import { questPage, readStudyQuest, saveStudyQuest } from "./studyQuest.js";
import { recordStudyResults } from "../forest/database.js";

// ==================================
// INITIALIZE
// ==================================

const game = new GameEngine();
const questionManager = new QuestionManager();
const scoreManager = new ScoreManager();

let concepts = [];
let subject = "";
let quizId = null;
let quizQuestions = [];
let attempt = 0;
let answering = false;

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
    standing: "games/assets/standing.png",
    attacking: "games/assets/attacking.png",
    hurt: "games/assets/hurt.png",
    victory: "games/assets/victory.png",
    defeat: "games/assets/defeat.png"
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

function handleAnswer(selectedIndex) {
    if (game.status !== "playing" || answering) return;

    const question = questionManager.getCurrentQuestion();

    if (!question) return;

    const currentAttempt = attempt;
    answering = true;
    setAnswerButtonsDisabled(true);

    const result = scoreManager.recordAnswer(
        question,
        selectedIndex,
        selectedIndex === question.correctIndex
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
    if (state.status === "gameover" || state.status === "victory") {
        endGame();
        return;
    }

    // Wait for the battle animation
    setTimeout(() => {

        if (currentAttempt !== attempt || game.status !== "playing") return;

        updateArena("standing");

        game.resetCharacterStates();

        // Move to the next question
        const nextQuestion = questionManager.nextQuestion();

        if (nextQuestion) {
            answering = false;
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
    elements.uploadButton.disabled = false;

    elements.analysisSection.hidden = false;

    await showAnalysis();
}

// ==================================
// AI LEARNING ANALYSIS
// ==================================

async function showAnalysis() {
    elements.analysisContent.textContent =
        "Generating your learning analysis...";

    const currentAttempt = attempt;
    const quiz = { quizId, concepts, questions: quizQuestions, subject };
    const answers = scoreManager.getAnswers();
    try {
        const analysis = await analyzeQuizResult(
            quiz.quizId,
            quiz.concepts,
            quiz.questions,
            answers
        );
        if (currentAttempt !== attempt || quiz.questions !== quizQuestions) return;
        recordStudyResults(quiz, answers);

        elements.analysisContent.innerHTML = "";

        const accuracyData = analysis.accuracy || {};

        const diagnosis = analysis.diagnosis || {};

        const heading = document.createElement("h4");
        heading.textContent = "Learning Summary";

        const summary = document.createElement("p");
        summary.textContent =
            diagnosis.summary ?? analysis.summary ?? "Keep practising!";

        const accuracy = document.createElement("p");
        accuracy.textContent =
            `Accuracy: ${accuracyData.accuracyPercent ?? analysis.overallPercent ?? accuracyData.overallPercent ?? 0}%`;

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

        const focus = new Map();
        const diagnoses = diagnosis.diagnoses ?? [];
        for (const item of analysis.mistakes ?? []) {
            const id = String(item.conceptId);
            const explanation = diagnoses.find(detail => String(detail.questionId) === String(item.questionId));
            if (explanation || !focus.has(id)) {
                focus.set(id, { ...explanation, suspectedMisconception: item.revealedMisconception });
            }
        }
        for (const item of analysis.focusAreas ?? []) focus.set(String(item.conceptId), item);
        for (const item of analysis.scores ?? []) {
            const id = String(item.conceptId);
            if (item.correct < item.asked && !focus.has(id)) focus.set(id, item);
        }
        for (const concept of quiz.concepts) {
            const area = focus.get(String(concept.id));
            if (area) addStudyQuest(elements.analysisContent, area, concept, quiz);
        }

    } catch (error) {
        if (currentAttempt !== attempt || quiz.questions !== quizQuestions) return;
        console.error("Analysis error:", error);

        elements.analysisContent.textContent =
            "Unable to generate AI analysis. Please try again later.";
    }
}

function addStudyQuest(focus, area, concept, quiz) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "study-quest-button";
    button.textContent = `Animate: ${concept.title}`;

    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.hidden = true;
    button.addEventListener("click", () => {
        try {
            saveStudyQuest({
                quiz,
                request: {
                    conceptId: String(concept.id),
                    question: `Explain ${concept.title} in a short visual lesson.`,
                    context: [concept.summary, area.suspectedMisconception || area.whyWrong, area.howToFix]
                        .filter(Boolean).join("\n")
                }
            });
        } catch {
            status.textContent = "Could not save this quest. Check that session storage is available.";
            status.hidden = false;
            return;
        }
        location.assign(questPage);
    });
    focus.append(button, status);
}

function restorePracticeQuiz() {
    if (location.hash !== "#practice") return;
    const quiz = readStudyQuest()?.quiz;
    if (!Array.isArray(quiz?.concepts) || !Array.isArray(quiz.questions)) return;

    try {
        questionManager.setQuestions(quiz.questions);
        ({ concepts, quizId, questions: quizQuestions } = quiz);
        subject = quiz.subject ?? "";
        elements.startButton.disabled = false;
        elements.gameMessage.textContent = "Ready to practice! Press START GAME.";
        elements.questionText.textContent = "Press START GAME to begin!";
        elements.questionProgress.textContent = `Question 0 / ${quizQuestions.length}`;
    } catch {
        elements.gameMessage.textContent = "Could not restore your quiz. Upload a PDF to start again.";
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
    elements.startButton.disabled = true;

    elements.uploadMessage.textContent =
        "Extracting knowledge points...";

    try {
        const base64 = await fileToBase64(file);

        const extracted = await extractPdfInfo(base64);

        concepts = extracted.concepts;
        subject = extracted.subject || extracted.title || "";

        elements.uploadMessage.textContent =
            "Generating quiz questions...";

        const quizData = await generateDiagnosisQuiz(concepts);

        quizId = quizData.quizId;
        quizQuestions = quizData.questions;

        questionManager.setQuestions(quizQuestions);
        elements.analysisSection.hidden = true;
        elements.restartButton.hidden = true;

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

    attempt++;
    answering = false;

    game.startGame();

    elements.startButton.disabled = true;
    elements.uploadButton.disabled = true;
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
    if (elements.uploadButton.disabled) return;
    scoreManager.reset();
    questionManager.reset();

    attempt++;
    answering = false;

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
    restorePracticeQuiz();
    updateDisplay();

    checkBackend()
        .then(() => {
            console.log("Backend connected!");
        })
        .catch(error => {
            console.error("Backend connection failed:", error);
        });
}
