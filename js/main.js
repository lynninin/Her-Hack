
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

const game = new GameEngine();
const questionManager = new QuestionManager();
const scoreManager = new ScoreManager();

let concepts = [];
let quizId = null;
let quizQuestions = [];
let isAnswering = false;
let gameSession = 0;

// ==================================
// IMAGE ASSETS
// ==================================

const IMAGES = {
    standing: "assets/standing.png",
    attacking: "assets/attacking.png",
    hurt: "assets/hurt.png",
    victory: "assets/victory.png",
    defeat: "assets/defeat.png"
};

// ==================================
// HTML ELEMENTS
// ==================================

const elements = {
    pdfInput: document.getElementById("pdf-input"),
    uploadButton: document.getElementById("upload-btn"),

    startButton: document.getElementById("start-btn"),
    restartButton: document.getElementById("restart-btn"),

    arenaImage: document.getElementById("arena-image"),

    playerHP: document.getElementById("player-health-fill"),
    enemyHP: document.getElementById("enemy-health-fill"),

    playerHPText: document.getElementById("player-hp"),
    enemyHPText: document.getElementById("enemy-hp"),

    questionText: document.getElementById("question"),
    answerButtons: document.getElementById("options-container"),

    gameMessage: document.getElementById("game-message"),
    questionProgress: document.getElementById("progress"),
    questionNumber: document.getElementById("question-number"),

    scoreText: document.getElementById("score"),

    analysisSection: document.getElementById("analysis-section"),
    analysisResult: document.getElementById("analysis-content")
};

// ==================================
// CHECK ELEMENTS
// ==================================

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

// ==================================
// CHANGE SCENE
// ==================================

function changeScene(state) {
    if (!IMAGES[state]) return;

    elements.arenaImage.src = IMAGES[state];
    elements.arenaImage.alt = `Battle scene: ${state}`;
}

// ==================================
// UPDATE DISPLAY
// ==================================

function updateDisplay() {
    const state = game.getGameState();

    elements.playerHP.style.width =
        `${state.playerHP}%`;

    elements.enemyHP.style.width =
        `${state.enemyHP}%`;

    elements.playerHPText.textContent =
        state.playerHP;

    elements.enemyHPText.textContent =
        state.enemyHP;

    elements.scoreText.textContent =
        `${scoreManager.correct} correct answers | ${scoreManager.wrong} wrong answers`;
}

// ==================================
// RENDER QUESTION
// ==================================

function renderQuestion() {
    const question = questionManager.getCurrentQuestion();

    if (!question) {
        endGame();
        return;
    }

    elements.questionText.textContent = question.prompt;

    const progress = questionManager.getProgress();

    elements.questionProgress.textContent =
        `Question ${progress.current} / ${progress.total}`;

    elements.questionNumber.textContent =
        progress.current;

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
// DISABLE BUTTONS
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
    if (game.status !== "playing" || isAnswering) return;

    const question = questionManager.getCurrentQuestion();

    if (!question) return;

    isAnswering = true;
    setAnswerButtonsDisabled(true);

    const result = scoreManager.recordAnswer(
        question,
        selectedIndex
    );

    if (result.isCorrect) {
        elements.gameMessage.textContent =
            "CORRECT! Player attacks!";

        elements.gameMessage.className =
            "game-message correct";

        changeScene("attacking");
        game.correctAnswer();

    } else {
        elements.gameMessage.textContent =
            "WRONG! Player gets hurt!";

        elements.gameMessage.className =
            "game-message wrong";


        elements.gameMessage.className =
            "game-message wrong";

        changeScene("hurt");
        game.wrongAnswer();
    }

    updateDisplay();

    if (game.status === "victory") {
        finishGame("victory");
        return;
    }

    if (game.status === "gameover") {
        finishGame("defeat");
        return;
    }

    const currentSession = gameSession;

    const state = game.getGameState();

    if (state.playerHP <= 0 || state.status === "gameover") {
        finishGame("defeat");
        return;
    }

    const currentSession = gameSession;

    setTimeout(() => {
        if (currentSession !== gameSession) return;
        if (game.status !== "playing") return;

        game.resetCharacterStates();

        changeScene("standing");

        const nextQuestion = questionManager.nextQuestion();

        if (nextQuestion) {
            isAnswering = false;
            updateDisplay();
            renderQuestion();
        } else {
            endGame();
        }

    }, 900);
}

// ==================================
// END GAME
// ==================================

function endGame() {
    const state = game.getGameState();

    if (state.playerHP > 0) {
        finishGame("victory");
    } else {
        finishGame("defeat");
    }
}

// ==================================
// FINISH GAME
// ==================================

async function finishGame(result) {
    if (
        game.status === "victory" ||
        game.status === "gameover"
    ) return;

    isAnswering = false;

    if (result === "victory") {
        game.status = "victory";
        game.playerState = "victory";
        game.enemyState = "defeat";

        changeScene("victory");

        elements.gameMessage.textContent =
            "PLAYER WINS! YOU DEFEATED THE ENEMY!";

        elements.gameMessage.className =
            "victory-message";

    } else {
        game.status = "gameover";
        game.playerState = "defeat";
        game.enemyState = "victory";

        changeScene("defeat");

        elements.gameMessage.textContent =
            "GAME OVER! THE ENEMY WINS!";

        elements.gameMessage.className =
            "defeat-message";
    }

    elements.questionText.textContent =
        "Battle finished!";

    elements.answerButtons.innerHTML = "";

    elements.restartButton.hidden = false;
    elements.startButton.disabled = true;

    updateDisplay();

    elements.analysisSection.hidden = false;

    await showAnalysis();
}

// ==================================
// AI ANALYSIS
// ==================================

async function showAnalysis() {
    elements.analysisResult.textContent =
        "Generating your learning analysis...";

    const quiz = { quizId, concepts, questions: quizQuestions };
    const currentSession = gameSession;
    try {
        const analysis = await analyzeQuizResult(
            quiz.quizId,
            quiz.concepts,
            quiz.questions,
            scoreManager.getAnswers()
        );
        if (currentSession !== gameSession || quiz.questions !== quizQuestions) return;

        elements.analysisResult.innerHTML = "";

        const summary = document.createElement("p");
        summary.textContent = analysis.summary ?? analysis.diagnosis?.summary ?? "";

        const accuracy = document.createElement("p");
        accuracy.textContent =
            `Accuracy: ${analysis.accuracy?.accuracyPercent ?? analysis.overallPercent ?? analysis.accuracy?.overallPercent ?? 0}%`;

        const focus = document.createElement("div");

        const diagnoses = analysis.diagnosis?.diagnoses ?? [];
        const focusAreas = analysis.focusAreas?.length ? analysis.focusAreas : (
            analysis.mistakes?.map(mistake => ({
                ...diagnoses.find(diagnosis => String(diagnosis.questionId) === String(mistake.questionId)),
                conceptId: mistake.conceptId,
                suspectedMisconception: mistake.revealedMisconception
            })) ?? analysis.scores?.filter(score => score.correct < score.asked) ?? []
        );
        const linkedConcepts = new Set();
        focusAreas.forEach(area => {
            const conceptId = String(area.conceptId);
            const concept = quiz.concepts.find(candidate => String(candidate.id) === conceptId);
            const item = document.createElement("p");

            const title = area.title || concept?.title || "Review this concept";
            const guidance = area.howToFix || area.whyWrong || area.suspectedMisconception;
            item.textContent = guidance ? `${title}: ${guidance}` : title;

            focus.appendChild(item);
            if (concept && !linkedConcepts.has(conceptId)) {
                addStudyQuest(focus, area, concept, quiz);
                linkedConcepts.add(conceptId);
            }
        });

        const steps = document.createElement("ul");

        (analysis.nextSteps || []).forEach(step => {
            const li = document.createElement("li");
            li.textContent = step;
            steps.appendChild(li);
        });

        elements.analysisResult.append(
            summary,
            accuracy,
            focus,
            steps
        );

    } catch (error) {
        if (currentSession !== gameSession || quiz.questions !== quizQuestions) return;
        console.error(error);

        elements.analysisResult.textContent =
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

        elements.questionText.textContent =
            "Press START GAME to begin!";

        elements.analysisSection.hidden = true;

        changeScene("standing");

    } catch (error) {
        console.error(error);

        elements.gameMessage.textContent =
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

    gameSession++;
    isAnswering = false;

    scoreManager.reset();
    questionManager.reset();

    game.startGame();

    elements.startButton.disabled = true;
    elements.restartButton.hidden = true;

    elements.analysisSection.hidden = true;

    elements.gameMessage.textContent = "FIGHT!";
    elements.gameMessage.className = "game-message";

    changeScene("standing");

    updateDisplay();
    renderQuestion();
}

// ==================================
// RESTART GAME
// ==================================

function restartGame() {
    gameSession++;
    isAnswering = false;

    scoreManager.reset();
    questionManager.reset();

    game.resetGame();

    elements.restartButton.hidden = true;
    elements.startButton.disabled = false;

    elements.gameMessage.textContent =
        "Ready for another battle!";

    elements.gameMessage.className = "game-message";

    elements.questionText.textContent =
        "Press START GAME to begin!";

    elements.questionProgress.textContent =
        `Question 0 / ${quizQuestions.length}`;

    elements.questionNumber.textContent = "0";

    elements.answerButtons.innerHTML = "";

    elements.analysisSection.hidden = true;

    changeScene("standing");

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

    changeScene("standing");
    restorePracticeQuiz();

    updateDisplay();

    checkBackend()
        .then(() => {
            console.log("Backend connected!");
        })
        .catch(() => {
            console.log("Backend not available yet.");
        });
}
