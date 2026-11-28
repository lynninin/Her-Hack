
import { GameEngine } from "./gameEngine.js";

import {
    extractPdfInfo,
    generateDiagnosisQuiz,
    analyzeQuizResult
} from "./api.js";

// ------------------------------------
// GAME DATA
// ------------------------------------

let game = null;
let concepts = [];
let quiz = null;
let analysisStarted = false;

const $ = id => document.getElementById(id);

// ------------------------------------
// HTML ELEMENTS
// ------------------------------------

const elements = {
    pdfInput: $("pdf-input"),
    uploadButton: $("upload-button"),
    startButton: $("start-button"),
    restartButton: $("restart-button"),

    uploadMessage: $("upload-message"),

    playerHP: $("player-hp"),
    enemyHP: $("enemy-hp"),

    playerBar: $("player-bar"),
    enemyBar: $("enemy-bar"),

    playerImage: $("player-image"),
    enemyImage: $("enemy-image"),

    question: $("question"),
    options: $("options"),

    message: $("message"),
    score: $("score"),
    progress: $("progress"),

    analysis: $("analysis")
};

// ------------------------------------
// PDF TO BASE64
// ------------------------------------

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
            const base64 = reader.result.split(",")[1];
            resolve(base64);
        };

        reader.onerror = () => {
            reject(new Error("Could not read PDF"));
        };

        reader.readAsDataURL(file);
    });
}

// ------------------------------------
// UPLOAD PDF
// ------------------------------------

async function handlePDFUpload() {
    const file = elements.pdfInput.files[0];

    if (!file) {
        elements.uploadMessage.textContent =
            "Please select a PDF first.";
        return;
    }

    if (file.type !== "application/pdf") {
        elements.uploadMessage.textContent =
            "Please upload a PDF file.";
        return;
    }

    try {
        elements.uploadButton.disabled = true;

        elements.uploadMessage.textContent =
            "Extracting knowledge points...";

        const pdfBase64 = await fileToBase64(file);

        const result = await extractPdfInfo(pdfBase64);

        if (!result.concepts?.length) {
            throw new Error("No knowledge points found.");
        }

        concepts = result.concepts;

        elements.uploadMessage.textContent =
            `${concepts.length} knowledge points extracted successfully!`;

        elements.startButton.disabled = false;

    } catch (error) {
        console.error(error);

        elements.uploadMessage.textContent =
            error.message;

    } finally {
        elements.uploadButton.disabled = false;
    }
}

// ------------------------------------
// GENERATE QUIZ
// ------------------------------------

async function createQuiz() {
    quiz = await generateDiagnosisQuiz(
        concepts,
        1
    );

    if (!quiz.questions?.length) {
        throw new Error("No questions generated.");
    }

    // Validate all questions before starting.
    for (const question of quiz.questions) {
        if (
            !question.prompt ||
            !Array.isArray(question.options) ||
            !Number.isInteger(question.correctIndex) ||
            !question.options[question.correctIndex]
        ) {
            throw new Error(
                `Invalid question format: ${question.id}`
            );
        }
    }

    return quiz;
}

// ------------------------------------
// START GAME
// ------------------------------------

async function startGame() {
    try {
        if (!concepts.length) {
            elements.message.textContent =
                "Please upload a PDF first.";
            return;
        }

        elements.startButton.disabled = true;
        elements.message.textContent =
            "GENERATING QUESTIONS...";

        elements.options.innerHTML = "";
        elements.analysis.innerHTML = "";

        await createQuiz();

        game = new GameEngine(quiz.questions);

        await game.startGame();

        analysisStarted = false;

        elements.startButton.hidden = true;
        elements.restartButton.hidden = true;

        elements.message.textContent = "FIGHT!";
        elements.message.className = "game-message";

        renderGame();

    } catch (error) {
        console.error(error);

        elements.message.textContent =
            error.message;

    } finally {
        elements.startButton.disabled = false;
    }
}

// ------------------------------------
// UPDATE HP
// ------------------------------------

function updateHealth(health) {
    elements.playerHP.textContent =
        health.playerHP;

    elements.enemyHP.textContent =
        health.enemyHP;

    elements.playerBar.style.width =
        `${health.playerHP}%`;

    elements.enemyBar.style.width =
        `${health.enemyHP}%`;
}

// ------------------------------------
// UPDATE CHARACTER IMAGES
// ------------------------------------

function updateImages(playerState, enemyState) {
    const playerImage = game.getImage(playerState);
    const enemyImage = game.getImage(enemyState);

    if (playerImage) {
        elements.playerImage.src = playerImage.src;
    }

    if (enemyImage) {
        elements.enemyImage.src = enemyImage.src;
    }

    elements.playerImage.className = playerState;
    elements.enemyImage.className = enemyState;
}

// ------------------------------------
// UPDATE SCORE
// ------------------------------------

function updateScore(score) {
    elements.score.textContent =
        `Correct: ${score.correct} | Wrong: ${score.wrong} | Accuracy: ${score.accuracy}%`;
}

// ------------------------------------
// RENDER GAME
// ------------------------------------

function renderGame() {
    if (!game) return;

    const info = game.getGameInfo();

    updateHealth(info.health);
    updateImages(info.playerState, info.enemyState);
    updateScore(info.score);

    elements.progress.textContent =
        `QUESTION ${info.progress.current} / ${info.progress.total}`;

    const question = info.question;

    if (!question) {
        return;
    }

    elements.question.textContent =
        question.prompt;

    elements.options.innerHTML = "";

    question.options.forEach((option, index) => {
        const button = document.createElement("button");

        button.className = "answer-btn";
        button.textContent = option;

        button.addEventListener("click", () => {
            handleAnswer(index);
        });

        elements.options.appendChild(button);
    });
}

// ------------------------------------
// HANDLE ANSWER
// ------------------------------------

function handleAnswer(index) {
    if (!game || game.status !== "playing") return;

    // Prevent multiple clicks.
    const buttons =
        elements.options.querySelectorAll("button");

    buttons.forEach(button => {
        button.disabled = true;
    });

    const result = game.submitAnswer(index);

    if (!result) return;

    updateHealth(result.health);
    updateScore(result.score);

    updateImages(
        result.playerState,
        result.enemyState
    );

    // Show correct answer feedback.
    if (result.isCorrect) {
        elements.message.textContent =
            "CORRECT! PLAYER ATTACKS!";
        elements.message.className = "game-message correct";
    } else {
        elements.message.textContent =
            "WRONG! ENEMY COUNTERATTACKS!";
        elements.message.className = "game-message wrong";
    }

    const correctOption =
        quiz.questions.find(
            q => q.id === Object.keys(game.getAnswers()).at(-1)
        );

    const correctAnswer =
        quiz.questions.find(
            q => q.id === Object.keys(game.getAnswers()).at(-1)
        );

    const currentQuestion =
        quiz.questions.find(
            q => String(q.id) ===
            String(Object.keys(game.getAnswers()).at(-1))
        );

    if (currentQuestion) {
        const answerText =
            currentQuestion.options[currentQuestion.correctIndex];

        elements.message.textContent +=
            result.isCorrect
                ? ""
                : ` Correct answer: ${answerText}`;
    }

    setTimeout(() => {
        if (result.status === "win") {
            finishGame("PLAYER WINS!", "win");

        } else if (result.status === "gameover") {
            finishGame("GAME OVER!", "gameover");

        } else if (result.status === "questionsFinished") {
            finishGame("QUESTIONS FINISHED!", "finished");

        } else {
            elements.message.className = "game-message";
            renderGame();
        }
    }, 900);
}

// ------------------------------------
// END GAME
// ------------------------------------

async function finishGame(message, resultType) {
    elements.message.textContent = message;

    elements.question.textContent =
        message;

    elements.options.innerHTML = "";

    if (resultType === "win") {
        elements.message.className =
            "game-message victory-message";
    } else if (resultType === "gameover") {
        elements.message.className =
            "game-message defeat-message";
    }

    elements.restartButton.hidden = false;

    // Analyze results only once.
    if (!analysisStarted) {
        analysisStarted = true;
        await showAnalysis();
    }
}

// ------------------------------------
// AI RESULT ANALYSIS
// ------------------------------------

async function showAnalysis() {
    try {
        elements.analysis.textContent =
            "Analyzing your answers...";

        const result = await analyzeQuizResult(
            concepts,
            quiz,
            game.getAnswers()
        );

        elements.analysis.innerHTML = "";

        const title = document.createElement("h3");
        title.textContent = "QUIZ ANALYSIS";

        const summary = document.createElement("p");
        summary.textContent = result.summary;

        const percentage = document.createElement("p");
        percentage.textContent =
            `Overall accuracy: ${result.overallPercent}%`;

        elements.analysis.append(
            title,
            percentage,
            summary
        );

        (result.focusAreas || []).forEach(area => {
            const item = document.createElement("div");

            const heading = document.createElement("h4");
            heading.textContent = area.title;

            const misconception = document.createElement("p");
            misconception.textContent =
                `Possible misconception: ${area.suspectedMisconception}`;

            const suggestion = document.createElement("p");
            suggestion.textContent =
                `How to improve: ${area.howToFix}`;

            item.append(
                heading,
                misconception,
                suggestion
            );

            elements.analysis.appendChild(item);
        });

        if (result.nextSteps?.length) {
            const nextTitle = document.createElement("h4");
            nextTitle.textContent = "NEXT STEPS";

            elements.analysis.appendChild(nextTitle);

            result.nextSteps.forEach(step => {
                const p = document.createElement("p");
                p.textContent = `• ${step}`;
                elements.analysis.appendChild(p);
            });
        }

    } catch (error) {
        console.error("Analysis error:", error);

        elements.analysis.textContent =
            "Quiz analysis is currently unavailable.";
    }
}

// ------------------------------------
// RESTART
// ------------------------------------

async function restartGame() {
    if (!concepts.length) return;

    try {
        elements.restartButton.disabled = true;

        elements.analysis.innerHTML = "";
        elements.message.textContent = "RESTARTING...";

        game = new GameEngine(quiz.questions);

        await game.startGame();

        analysisStarted = false;

        elements.restartButton.hidden = true;

        elements.message.textContent = "FIGHT!";
        elements.message.className = "game-message";

        renderGame();

    } catch (error) {
        console.error(error);
        elements.message.textContent = error.message;

    } finally {
        elements.restartButton.disabled = false;
    }
}

// ------------------------------------
// EVENT LISTENERS
// ------------------------------------

elements.uploadButton.addEventListener(
    "click",
    handlePDFUpload
);

elements.startButton.addEventListener(
    "click",
    startGame
);

elements.restartButton.addEventListener(
    "click",
    restartGame
);
