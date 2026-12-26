import "dotenv/config";
import express from "express";
import cors from "cors";
import crypto from "node:crypto";
import { createAnimationReuse } from "./animationReuse.js";
import { fileURLToPath } from "node:url";
import {
  extractPdfInfo,
  generateDiagnosisQuiz,
  diagnoseWrongAnswers,
  generateAnimationLesson,
  AnimationGenerationError,
  getGeminiModel,
} from "./gemini.js";

import {
  gradeOneQuestion,
  gradeQuizAnswers
} from "./grader.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// In-memory store so Nuoyi's game can submit { quizId, answers }
// even if it doesn't send the full quiz object back.
const quizStore = new Map();

app.use(cors());
app.use(express.json({ limit: "25mb" }));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    model: getGeminiModel(),
  });
});

// 1. POST /api/extract — Yuki's subject + concept tree from PDF
app.post("/api/extract", async (req, res) => {
  try {
    const { pdfBase64, maxConcepts = 12 } = req.body || {};
    if (!pdfBase64 || typeof pdfBase64 !== "string") {
      return res.status(400).json({ error: "pdfBase64 (base64 string) is required." });
    }

    // Strip data URL prefix if frontend sent "data:application/pdf;base64,..."
    const cleanBase64 = pdfBase64.replace(/^data:application\/pdf;base64,/, "");
    const extracted = await extractPdfInfo({ pdfBase64: cleanBase64, maxConcepts });

    const subjectName = (extracted.subject || extracted.title || "General").trim();
    const subjectSlug =
      subjectName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "general";

    return res.json({
      title: extracted.title,
      subject: subjectName,
      subjectIsland: {
        name: subjectName,
        slug: subjectSlug,
        conceptCount: extracted.concepts.length,
      },
      concepts: extracted.concepts,
    });
  } catch (err) {
    console.error("[POST /api/extract]", err);
    return res.status(500).json({ error: err.message || "Failed to extract PDF info." });
  }
});

// 2. POST /api/quiz — Generate diagnosis quiz for Nuoyi's game
app.post("/api/quiz", async (req, res) => {
  try {
    const { concepts, questionsPerConcept = 1 } = req.body || {};
    if (!Array.isArray(concepts) || concepts.length === 0) {
      return res.status(400).json({ error: "concepts array is required." });
    }
    if (!Number.isSafeInteger(questionsPerConcept) || questionsPerConcept < 1) {
      return res.status(400).json({ error: "questionsPerConcept must be a positive integer." });
    }

    const quiz = await generateDiagnosisQuiz({ concepts, questionsPerConcept });
    const quizId = `quiz_${crypto.randomUUID().slice(0, 8)}`;

    // Save server-side so /api/analyze can grade by quizId alone if needed
    quizStore.set(quizId, { quiz, concepts });

    return res.json({
      quizId,
      questions: quiz.questions,
    });
  } catch (err) {
    console.error("[POST /api/quiz]", err);
    return res.status(500).json({ error: err.message || "Failed to generate quiz." });
  }
});

// POST /api/answer
// Grades ONE question at a time.

app.post("/api/answer", async (req, res) => {
  try {
    const {
      quizId,
      questionId,
      answerIndex,
      attemptId
    } = req.body || {};

    // Validate request
    if (!quizId || !questionId || !attemptId) {
      return res.status(400).json({
        error: "quizId, questionId and attemptId are required."
      });
    }

    if (
      answerIndex !== null &&
      !Number.isInteger(answerIndex)
    ) {
      return res.status(400).json({
        error: "answerIndex must be an integer or null."
      });
    }

    // Find quiz
    const stored = quizStore.get(quizId);

    if (!stored) {
      return res.status(404).json({
        error: "Quiz not found."
      });
    }

    // Find question
    const question = stored.quiz.questions.find(
      q => String(q.id) === String(questionId)
    );

    if (!question) {
      return res.status(404).json({
        error: "Question not found."
      });
    }

    // Grade answer
    const result = gradeOneQuestion(
      question,
      answerIndex
    );

    // TODO: Save result to your database here.
    // await saveAnswerToDatabase({
    //   quizId,
    //   attemptId,
    //   ...result
    // });

    // Return feedback
    return res.json({
      questionId: result.questionId,
      isCorrect: result.isCorrect,
      chosenAnswer: result.chosenAnswer,
      correctAnswer: result.correctAnswer,
      explanation: result.explanation
    });

  } catch (err) {
    console.error("[POST /api/answer]", err);

    return res.status(500).json({
      error: err.message || "Failed to grade answer."
    });
  }
});

// 3. POST /api/analyze — Compute accuracy + misconception diagnosis for Yuki & game summary

app.post("/api/analyze", async (req, res) => {
  try {
    const { quizId, concepts, quiz, answers } = req.body || {};

    if (
      !answers ||
      typeof answers !== "object" ||
      Array.isArray(answers)
    ) {
      return res.status(400).json({
        error: "answers object is required."
      });
    }

    const stored = quizId ? quizStore.get(quizId) : null;

    const resolvedQuiz =
      quiz?.questions?.length ? quiz : stored?.quiz;

    const resolvedConcepts =
      Array.isArray(concepts) && concepts.length
        ? concepts
        : stored?.concepts || [];

    if (!resolvedQuiz?.questions?.length) {
      return res.status(400).json({
        error: "Quiz or valid quizId is required."
      });
    }

    // 1. Grade the entire quiz using JavaScript
    const graded = gradeQuizAnswers({
      questions: resolvedQuiz.questions,
      answers
    });

    // 2. Ask Gemini to diagnose mistakes
    const diagnosis = await diagnoseWrongAnswers({
      mistakes: graded.mistakes,
      concepts: resolvedConcepts
    });

    // 3. Return combined results
    return res.json({
      quizId: quizId || null,

      accuracy: {
        correctCount: graded.correctCount,
        totalQuestions: graded.totalQuestions,
        accuracyPercent: graded.accuracyPercent
      },

      results: graded.results,
      mistakes: graded.mistakes,

      diagnosis: diagnosis
    });

  } catch (err) {
    console.error("[POST /api/analyze]", err);

    return res.status(500).json({
      error: err.message || "Failed to analyze quiz."
    });
  }
});


const getAnimationLesson = createAnimationReuse(generateAnimationLesson);

// 4. POST /api/animation — Generate Lynn's Knowledge Forest SVG lesson JSON
app.post("/api/animation", async (req, res) => {
  try {
    const { question, conceptId = "", context = "", engine } = req.body || {};
    const lesson = await getAnimationLesson(req.get("X-Animation-Session"), { question, conceptId, context, engine });
    return res.json(lesson);
  } catch (err) {
    if (err instanceof AnimationGenerationError) {
      if (err.diagnostic) {
        console.error("[POST /api/animation]", JSON.stringify({ status: err.status, ...err.diagnostic }));
      }
      return res.status(err.status).json({ error: err.message });
    }
    console.error("[POST /api/animation] Unexpected animation error");
    return res.status(500).json({ error: "Failed to generate animation lesson." });
  }
});

app.use("/api/animation", (err, _req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON request body." });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Animation request body is too large." });
  }
  next(err);
});

app.use(express.static(fileURLToPath(new URL("../dist/", import.meta.url))));

export { app };

export function startServer() {
  return app.listen(PORT, "0.0.0.0", () => {
    console.log(`Her-Hack backend listening on 0.0.0.0:${PORT}`);
  });
}

if (import.meta.main) startServer();
