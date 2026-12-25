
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
import { readStudyQuest } from "./studyQuest.js";
import { getBattle, saveBattle, summarize } from "../shared/learning.js";
import { sampleQuiz } from "./sampleQuiz.js";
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

    const selectedButton = elements.answerButtons.querySelectorAll("button")[selectedIndex];
    selectedButton?.classList.add(result.isCorrect ? "selected-correct" : "selected-wrong");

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

    persistBattle(state.status !== "playing" || scoreManager.getTotal() === quizQuestions.length ? "finished" : "playing");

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

    document.getElementById("sample-btn").disabled = false;
    elements.questionProgress.textContent = `${scoreManager.getTotal()} / ${quizQuestions.length} answered`;
    elements.restartButton.hidden = false;
    elements.uploadButton.disabled = false;

    elements.analysisSection.hidden = false;

    persistBattle("finished");
    await showAnalysis();
}

// ==================================
// AI LEARNING ANALYSIS
// ==================================

function currentQuiz() { return { quizId, concepts, questions: quizQuestions, subject }; }
function persistBattle(phase) {
    const quiz = currentQuiz(), answers = scoreManager.getAnswers();
    const saved = saveBattle(quiz, answers, phase);
    recordStudyResults(quiz, answers);
    if (!saved) elements.uploadMessage.textContent = "Browser storage is unavailable; progress cannot be saved.";
}
async function showAnalysis() {
    const quiz = currentQuiz(), answers = scoreManager.getAnswers(), currentAttempt = attempt;
    const result = summarize(quiz, answers);
    const root = elements.analysisContent;
    root.replaceChildren();
    const summary = document.createElement("p");
    summary.textContent = `${result.correct}/${result.answered} correct · ${result.accuracy ?? 0}% accuracy. Your forest is updated.`;
    root.append(summary);
    for (const concept of result.weak) {
        const link = document.createElement("a");
        link.className = "kf-action";
        link.href = "animations/animation.html?concept=" + encodeURIComponent(concept.id) + "&from=battle";
        link.textContent = "Review " + concept.title;
        root.append(link, document.createTextNode(" "));
    }
    if (quizId === "local-sample") return;
    try {
        const analysis = await analyzeQuizResult(quiz.quizId, quiz.concepts, quiz.questions, answers);
        if (currentAttempt !== attempt || quiz.questions !== quizQuestions) return;
        const diagnosis = analysis.diagnosis || {};
        const text = document.createElement("p");
        text.textContent = diagnosis.summary ?? analysis.summary ?? "Keep practising!";
        root.append(text);
        for (const item of diagnosis.diagnoses || []) {
            const p = document.createElement("p");
            p.textContent = `Question ${item.questionId}: ${item.whyWrong || ""} ${item.howToFix || ""}`;
            root.append(p);
        }
    } catch {
        if (currentAttempt !== attempt) return;
        const p = document.createElement("p");
        p.textContent = "AI explanation is unavailable, but your results and review links are saved.";
        root.append(p);
    }
}
function prepareQuiz(quiz) {
    quizQuestions = questionManager.setQuestions(quiz.questions);
    ({ concepts, quizId } = quiz);
    subject = quiz.subject || "";
    restartGame();
}
function restoreBattle() {
    const saved = getBattle();
    if (!saved) {
        if (location.hash === "#practice" && readStudyQuest()?.quiz) prepareQuiz(readStudyQuest().quiz);
        return;
    }
    const { quiz, answers, phase } = saved;
    quizQuestions = questionManager.setQuestions(quiz.questions);
    ({ concepts, quizId, subject } = quiz);
    if (phase === "ready") { restartGame(); return; }
    game.startGame();
    elements.startButton.disabled = true;
    elements.uploadButton.disabled = true;
    document.getElementById("sample-btn").disabled = true;
    for (const q of quizQuestions) {
        if (!Object.hasOwn(answers, q.id)) break;
        const correct = answers[q.id] === q.correctIndex;
        scoreManager.recordAnswer(q, answers[q.id], correct);
        if (correct) game.correctAnswer(); else game.wrongAnswer();
        questionManager.nextQuestion();
    }
    if (phase === "finished" || game.status !== "playing" || !questionManager.hasQuestions()) endGame();
    else {
        elements.gameMessage.textContent = "Battle resumed!";
        game.resetCharacterStates();
        renderQuestion();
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
    document.getElementById("sample-btn").disabled = true;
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

        quizQuestions = questionManager.setQuestions(quizQuestions);
        scoreManager.reset();
        game.resetGame();
        attempt++;
        persistBattle("ready");
        updateDisplay();
        updateArena("standing");
        elements.questionText.textContent = "Press START GAME to begin!";
        elements.answerButtons.replaceChildren();
        elements.questionProgress.textContent = `Question 0 / ${quizQuestions.length}`;
        elements.questionNumber.textContent = "0";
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
        document.getElementById("sample-btn").disabled = false;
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
    persistBattle("playing");
    document.getElementById("sample-btn").disabled = true;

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
    persistBattle("ready");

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
    document.getElementById("sample-btn").addEventListener("click", () => { prepareQuiz(sampleQuiz); elements.uploadMessage.textContent = "Sample quiz ready. Press START GAME."; });
    try { restoreBattle(); } catch (error) { console.error("Could not restore battle", error); }
    updateDisplay();

    checkBackend()
        .then(() => {
            console.log("Backend connected!");
        })
        .catch(error => {
            console.error("Backend connection failed:", error);
        });
}
