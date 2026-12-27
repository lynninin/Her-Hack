import {descriptorForQuestion,selectQuestionForReview} from '../animations/questionReview.js';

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
import { getBattle, saveBattle, summarize, clearBattle, getHistoricalBattle } from "../shared/learning.js";
import { sampleQuiz } from "./sampleQuiz.js";
import { recordStudyResults } from "../forest/database.js";
import { requestReviewAnimation } from "../animations/reviewAnimation.js";
import { formatAcademicText } from "../shared/academicNotation.js";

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

function setScreen(phase) {
    document.body.classList.toggle("is-playing", phase === "playing");
    document.body.classList.toggle("is-finished", phase === "finished");
}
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

    elements.playerHP.textContent = Math.round(state.playerHP);
    elements.enemyHP.textContent = Math.round(state.enemyHP);

    elements.scoreText.textContent =
        `${scoreManager.correct} correct | ${scoreManager.wrong} wrong`;
}

// ==================================
// RENDER QUESTION
// ==================================

function renderQuestion() {
    const question = questionManager.getCurrentQuestion();

    // No more questions: resolve victory from the complete quiz.
    if (!question) {
        endGame();
        return;
    }

    elements.questionText.textContent = formatAcademicText(question.prompt, subject);

    const progress = questionManager.getProgress();

    elements.questionProgress.textContent =
        `Question ${progress.current} / ${progress.total}`;

    elements.questionNumber.textContent = `${progress.current} / ${progress.total}`;
    document.getElementById("quiz-progress").value = scoreManager.getTotal();

    elements.answerButtons.innerHTML = "";

    question.options.forEach((option, index) => {
        const button = document.createElement("button");

        button.textContent = formatAcademicText(option, subject);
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
            "Correct!";

        updateArena("attacking");

    } else {
        elements.gameMessage.textContent =
            "Not quite!";

        updateArena("hurt");
    }

    const summary = summarize(currentQuiz(), scoreManager.getAnswers());
    game.answer(summary, result.isCorrect);
    updateDisplay();
    persistBattle(summary.answered === summary.total ? "finished" : "playing");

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
            // All questions completed; use the quiz result.
            endGame();
        }

        updateDisplay();

    }, 900);
}

// ==================================
// END GAME
// ==================================

async function endGame(save = true) {
    setScreen("finished");
    elements.questionNumber.textContent = `${scoreManager.getTotal()} / ${quizQuestions.length}`;
    setAnswerButtonsDisabled(true);

    const result = summarize(currentQuiz(), scoreManager.getAnswers());
    const outcome = game.finish(result);
    if (outcome === "victory") {
        updateArena("victory");
        elements.gameMessage.textContent = "Victory!";
    } else if (outcome === "gameover") {
        updateArena("defeat");
        elements.gameMessage.textContent = "Defeat";
    } else {
        updateArena("standing");
        elements.gameMessage.textContent = outcome === "draw" ? "Draw" : "Battle incomplete";
    }
    updateDisplay();

    elements.questionText.textContent =
        "Quiz complete";

    elements.answerButtons.innerHTML = "";

    document.getElementById("sample-btn").disabled = false;
    elements.questionProgress.textContent = `${scoreManager.getTotal()} / ${quizQuestions.length} answered`;
    elements.restartButton.hidden = false;
    elements.uploadButton.disabled = false;

    elements.analysisSection.hidden = false;

    document.getElementById("quiz-progress").value = scoreManager.getTotal();
    document.getElementById("new-quiz-btn").hidden = false;
    document.getElementById("subject-input").disabled = true;
    if (save) persistBattle("finished");
    await showAnalysis(save);
}

// ==================================
// AI LEARNING ANALYSIS
// ==================================

function currentQuiz() { return { quizId, concepts, questions: quizQuestions, subject }; }
function persistBattle(phase) {
    const quiz = currentQuiz(), answers = scoreManager.getAnswers();
    const saved = saveBattle(quiz, answers, phase);
    const forestSaved = recordStudyResults(quiz, answers);
    if (!saved || !forestSaved) elements.uploadMessage.textContent = "Browser storage is unavailable; progress cannot be saved.";
}
async function showAnalysis(includeAI = true) {
    const quiz = currentQuiz(), answers = scoreManager.getAnswers(), currentAttempt = attempt;
    const result = summarize(quiz, answers);
    const root = elements.analysisContent;
    root.replaceChildren();
    const summary = document.createElement("p");
    summary.className = "quiz-result-score";
    summary.textContent = `${result.accuracy ?? 0}%`;
    const detail = document.createElement("p");
    detail.textContent = `${result.correct}/${result.answered} correct · ${quiz.subject}`;
    root.append(summary, detail);
    for (const concept of result.weak) {
        const link = document.createElement("a");
        link.className = "kf-action";
        link.href = "animations/animation.html?concept=" + encodeURIComponent(concept.id) + "&from=battle&attempt=" + encodeURIComponent(getBattle()?.attemptId || "");
        link.textContent = "Review " + formatAcademicText(concept.title, subject);
        root.append(link, document.createTextNode(" "));
    }
    if (quizId === "local-sample" || !includeAI) return;
    // Prepare the exact first missed question that the cinema will open.
    // One request only; do not spend API quota generating the whole quiz.
    const first=result.weak[0],savedBattle=getBattle();
    if(first&&savedBattle){
        const question=selectQuestionForReview(savedBattle,first.id);
        void requestReviewAnimation(descriptorForQuestion(first,savedBattle,question), { prefetch: true }).catch(() => {});
    }
    try {
        const analysis = await analyzeQuizResult(quiz.quizId, quiz.concepts, quiz.questions, answers);
        if (currentAttempt !== attempt || quiz.questions !== quizQuestions) return;
        const diagnosis = analysis.diagnosis || {};
        const text = document.createElement("p");
        text.textContent = formatAcademicText(diagnosis.summary ?? analysis.summary ?? "Keep practising!", subject);
        root.append(text);
        for (const item of diagnosis.diagnoses || []) {
            const p = document.createElement("p");
            p.textContent = formatAcademicText(`Question ${item.questionId}: ${item.whyWrong || ""} ${item.howToFix || ""}`, subject);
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
    document.getElementById("subject-input").value = subject;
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
    document.getElementById("subject-input").value = subject;
    document.getElementById("quiz-progress").max = quizQuestions.length;
    if (phase === "ready") { restartGame(); return; }
    setScreen("playing");
    game.startGame();
    document.getElementById("subject-input").disabled = true;
    elements.startButton.disabled = true;
    elements.uploadButton.disabled = true;
    document.getElementById("sample-btn").disabled = true;
    for (const q of quizQuestions) {
        if (!Object.hasOwn(answers, q.id)) break;
        const correct = answers[q.id] === q.correctIndex;
        scoreManager.recordAnswer(q, answers[q.id], correct);
        questionManager.nextQuestion();
    }
    game.syncResult(summarize(currentQuiz(), scoreManager.getAnswers()));
    if (phase === "finished" || !questionManager.hasQuestions()) endGame(false);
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
    const override = !quizQuestions.length ? document.getElementById("subject-input").value.trim() : "";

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
        subject = override || extracted.subject || extracted.title || "Study Material";
        document.getElementById("subject-input").value = subject;

        elements.uploadMessage.textContent =
            "Generating quiz questions...";

        const quizData = await generateDiagnosisQuiz(concepts);

        quizId = quizData.quizId;
        quizQuestions = quizData.questions;

        quizQuestions = questionManager.setQuestions(quizQuestions);
        setScreen("ready");
        scoreManager.reset();
        game.resetGame();
        attempt++;
        document.getElementById("quiz-progress").max = quizQuestions.length;
        document.getElementById("quiz-progress").value = 0;
        document.getElementById("subject-input").disabled = false;
        document.getElementById("new-quiz-btn").hidden = true;
        persistBattle("ready");
        updateDisplay();
        updateArena("standing");
        elements.questionText.textContent = "Ready to begin?";
        elements.answerButtons.replaceChildren();
        elements.questionProgress.textContent = `Question 0 / ${quizQuestions.length}`;
        elements.questionNumber.textContent = "0";
        elements.analysisSection.hidden = true;
        elements.restartButton.hidden = true;

        elements.uploadMessage.textContent =
            "Quiz ready.";

        elements.gameMessage.textContent =
            "Ready";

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

    subject = quizId === "local-sample" ? "Sample practice" : (document.getElementById("subject-input").value.trim() || subject || "Study Material");
    document.getElementById("subject-input").value = subject;
    document.getElementById("subject-input").disabled = true;
    setScreen("playing");
    game.startGame();
    persistBattle("playing");
    document.getElementById("sample-btn").disabled = true;

    elements.startButton.disabled = true;
    elements.uploadButton.disabled = true;
    elements.restartButton.hidden = true;

    elements.analysisSection.hidden = true;
    elements.analysisContent.innerHTML = "";

    elements.gameMessage.textContent = "Your turn";

    updateArena("standing");

    updateDisplay();

    renderQuestion();
}

// ==================================
// RESTART GAME
// ==================================

function restartGame() {
    if (elements.uploadButton.disabled) return;
    setScreen("ready");
    scoreManager.reset();
    questionManager.reset();

    attempt++;
    answering = false;

    game.resetGame();
    document.getElementById("quiz-progress").max = quizQuestions.length;
    document.getElementById("quiz-progress").value = 0;
    document.getElementById("subject-input").disabled = quizId === "local-sample";
    document.getElementById("new-quiz-btn").hidden = true;
    persistBattle("ready");

    elements.restartButton.hidden = true;
    elements.startButton.disabled = false;

    elements.analysisSection.hidden = true;
    elements.analysisContent.innerHTML = "";

    elements.gameMessage.textContent =
        "Ready";

    elements.questionText.textContent =
        "Ready to begin?";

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

function newQuiz() {
    setScreen("ready");
    clearBattle();
    attempt++; answering = false;
    quizId = null; quizQuestions = []; concepts = []; subject = "";
    scoreManager.reset(); game.resetGame();
    elements.pdfInput.value = "";
    const field = document.getElementById("subject-input"); field.value = ""; field.disabled = false;
    elements.startButton.disabled = true; elements.restartButton.hidden = true;
    elements.analysisSection.hidden = true; elements.analysisContent.replaceChildren();
    document.getElementById("new-quiz-btn").hidden = true;
    elements.questionText.textContent = "Choose a quiz";
    elements.questionProgress.textContent = "0 answered";
    elements.questionNumber.textContent = "0";
    elements.answerButtons.replaceChildren();
    elements.uploadMessage.textContent = ""; elements.gameMessage.textContent = "Ready";
    document.getElementById("quiz-progress").value = 0;
    updateArena(); updateDisplay(); elements.pdfInput.focus();
}
if (checkElements()) {
    document.getElementById("new-quiz-btn").addEventListener("click", newQuiz);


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
    document.getElementById("sample-btn").addEventListener("click", () => { prepareQuiz(sampleQuiz); elements.uploadMessage.textContent = "Sample ready."; });
    try {
        const url = new URL(location.href);
        if (url.searchParams.get("new") === "1") { url.searchParams.delete("new"); history.replaceState(null,"",url); newQuiz(); }
        else if (url.searchParams.has("retry")) {
            const b = getHistoricalBattle(url.searchParams.get("retry"));
            url.searchParams.delete("retry"); history.replaceState(null,"",url);
            if (b) prepareQuiz(b.quiz); else restoreBattle();
        } else restoreBattle();
    } catch (error) { console.error("Could not restore battle", error); }
    updateDisplay();

    checkBackend()
        .then(() => {
            console.log("Backend connected!");
        })
        .catch(error => {
            console.error("Backend connection failed:", error);
        });
}
