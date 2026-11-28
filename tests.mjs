import fs from "node:fs";
import {
  extractPdfInfo,
  generateDiagnosisQuiz,
  analyzeQuizResult,
  generateReels,
} from "./gemini.js";

const step = (name) => console.log(`\n=== ${name} ===`);

// 1. Extract knowledge points
step("1. extractPdfInfo");
const pdfBase64 = fs.readFileSync("sample.pdf").toString("base64");
const info = await extractPdfInfo({ pdfBase64 });
console.log("Title:", info.title);
console.log("Concepts:", info.concepts.map((c) => `${c.id}: ${c.title}`));

// 2. Generate a diagnosis quiz
step("2. generateDiagnosisQuiz");
const quiz = await generateDiagnosisQuiz({ concepts: info.concepts });
console.log("Questions:", quiz.questions.length);
console.log("Sample:", JSON.stringify(quiz.questions[0], null, 2));

// 3a. Analyse: pretend the learner got everything right (no AI call needed)
step("3a. analyzeQuizResult (all correct)");
const perfect = Object.fromEntries(quiz.questions.map((q) => [q.id, q.correctIndex]));
console.log(await analyzeQuizResult({ concepts: info.concepts, quiz, answers: perfect }));

// 3b. Analyse: pretend the learner got everything wrong
step("3b. analyzeQuizResult (all wrong)");
const wrong = Object.fromEntries(
  quiz.questions.map((q) => [q.id, (q.correctIndex + 1) % q.options.length])
);
const analysis = await analyzeQuizResult({ concepts: info.concepts, quiz, answers: wrong });
console.log(JSON.stringify(analysis, null, 2));

// 4. Generate reels and a diagram, targeting the top weak spot
step("4. generateReels");
const focus = analysis.focusAreas[0]?.suspectedMisconception || "";
const reels = await generateReels({ concept: info.concepts[0], focus });
console.log(JSON.stringify(reels, null, 2));

console.log("\nAll steps finished.");