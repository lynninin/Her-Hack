import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";

/**
 * gemini.js — all Gemini API work in ONE file.
 *
 * Exports:
 *   1. extractPdfInfo({ pdfBase64 })            -> knowledge points (tree)
 *   2. generateDiagnosisQuiz({ concepts })      -> quiz that exposes misconceptions
 *   3. analyzeQuizResult({ concepts, quiz, answers }) -> scores + areas of focus
 *   4. generateReels({ concept })               -> reel cards + diagram spec
 *
 * Works in Deno (Base44 backend functions) and Node 18+ (global fetch).
 * Set the secret GEMINI_API_KEY. Never put the key in front-end code.
 * Model names change often: set GEMINI_MODEL or edit DEFAULT_MODEL after
 * checking Google's models page.
 */

const DEFAULT_MODEL = "gemini-4-hydrogen";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// ---------------------------------------------------------------------------
// Core helper: one place that talks to Gemini
// ---------------------------------------------------------------------------

function getEnv(name) {
  if (typeof Deno !== "undefined" && Deno.env) return Deno.env.get(name);
  if (typeof process !== "undefined" && process.env) return process.env[name];
  return undefined;
}

/** Strip ```json fences in case the model adds them, then parse. */
function parseJsonLoose(text) {
  const cleaned = String(text).replace(/```json|```/g, "").trim();
  return JSON.parse(cleaned);
}

function requestGemini(parts, { model, apiKey, signal, temperature }) {
  return fetch(`${API_BASE}/${model}:generateContent`, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { responseMimeType: "application/json", temperature },
    }),
  });
}

/**
 * Calls Gemini and returns parsed JSON.
 * parts: array of Gemini "parts" (text and/or inline_data).
 * Retries once if the response is not valid JSON.
 */
async function callGeminiJson(parts, { temperature = 0.4, retries = 1, signal } = {}) {
  const apiKey = getEnv("GEMINI_API_KEY");
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY secret");
  const model = getEnv("GEMINI_MODEL") || DEFAULT_MODEL;

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    signal?.throwIfAborted();
    try {
      const res = await requestGemini(parts, { model, apiKey, signal, temperature });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Gemini HTTP ${res.status}: ${body.slice(0, 300)}`);
      }

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("");
      if (!text) throw new Error("Gemini returned no text");
      return parseJsonLoose(text);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

const textPart = (text) => ({ text });
const pdfPart = (base64) => ({
  inline_data: { mime_type: "application/pdf", data: base64 },
});

// ---------------------------------------------------------------------------
// Small validators (never trust AI output blindly)
// ---------------------------------------------------------------------------

function assert(cond, msg) {
  if (!cond) throw new Error(`Invalid Gemini output: ${msg}`);
}

function validateConcepts(out) {
  assert(out && Array.isArray(out.concepts) && out.concepts.length > 0, "no concepts");
  const ids = new Set();
  for (const c of out.concepts) {
    assert(c.id && c.title && c.summary, "concept missing id/title/summary");
    ids.add(c.id);
  }
  // Fix dangling parent references instead of failing the whole run.
  for (const c of out.concepts) {
    if (c.parentId && !ids.has(c.parentId)) c.parentId = null;
    c.difficulty = Math.min(5, Math.max(1, Number(c.difficulty) || 3));
  }
  return out;
}

function validateQuiz(out, conceptIds) {
  assert(out && Array.isArray(out.questions) && out.questions.length > 0, "no questions");
  for (const q of out.questions) {
    assert(q.id && q.prompt, "question missing id/prompt");
    assert(Array.isArray(q.options) && q.options.length >= 2, "question needs options");
    assert(Number.isInteger(q.correctIndex) && q.options[q.correctIndex], "bad correctIndex");
    assert(conceptIds.has(q.conceptId), `unknown conceptId ${q.conceptId}`);
    // Make sure misconception tags line up with options.
    if (!Array.isArray(q.optionMisconceptions) || q.optionMisconceptions.length !== q.options.length) {
      q.optionMisconceptions = q.options.map(() => null);
    }
    q.optionMisconceptions[q.correctIndex] = null;
  }
  return out;
}

// ---------------------------------------------------------------------------
// TASK 1: Extract knowledge points from a PDF
// ---------------------------------------------------------------------------

/**
 * @param {{ pdfBase64: string, maxConcepts?: number }} input
 * @returns {Promise<{title:string, concepts:Array}>}
 * Each concept: { id, parentId, title, summary, difficulty(1-5), sourceHint }
 */
export async function extractPdfInfo({ pdfBase64, maxConcepts = 12 }) {
  assert(pdfBase64, "pdfBase64 is required");

  const prompt = `
You are building a study knowledge tree from the attached document.
Use ONLY facts found in the document. Do not invent content.

Return ONLY JSON in exactly this shape:
{
  "title": "title of the pdf"
  "subject": string,
  "concepts": [
    {
      "id": "c1",
      "parentId": null,
      "title": "short name",
      "summary" : "important points"
    }
  ]
}

Rules:
- 6 to ${maxConcepts} concepts, at most 2 levels deep (parentId is null or another concept's id).
- ids must be unique: c1, c2, c3...
- difficulty is an integer 1 (easy) to 5 (hard).
- Order concepts from foundational to advanced.`;

  const out = await callGeminiJson([pdfPart(pdfBase64), textPart(prompt)]);
  return validateConcepts(out);
}

// ---------------------------------------------------------------------------
// TASK 2: Generate a diagnosis quiz
// ---------------------------------------------------------------------------

/**
 * @param {{ concepts: Array, questionsPerConcept?: number }} input
 * Each wrong option is tagged with the misconception it would reveal.
 */
export async function generateDiagnosisQuiz({ concepts, questionsPerConcept = 1 }) {
  assert(Array.isArray(concepts) && concepts.length, "concepts are required");
  const conceptIds = new Set(concepts.map((c) => c.id));

  const slim = concepts.map(({ id, title, summary }) => ({ id, title, summary }));

  const prompt = `
Create a DIAGNOSIS quiz. The goal is not just to score the learner but to find
WHY they get things wrong.

Concepts (JSON):
${JSON.stringify(slim)}

{
  "game_id": "game_xxx where x is a digit ",
  "topic": "topic of the pdf",
  "questions": [
    {
      "id": 1,
      "question": "Your question 1",
      "options": [
        "A)...",
        "B)...",
        "C)...",
        "D)..."
      ],
      "correct_answer": "A/B/C/D",
      "difficulty": "easy/medium/hard"
    },
    {
      "id": 2,
      "question": "Which keyword declares a variable?",
      "options": [
        "function",
        "let",
        "return",
        "import"
      ],
      "correct_answer": "let",
      "difficulty": "easy"
    }
  ]
}


Rules:
- ${questionsPerConcept} question(s) per concept, conceptId must match a given id.
- 4 options each. Wrong options must be plausible and each reflect a DIFFERENT common misconception.
- optionMisconceptions has the same length as options; use null for the correct option.
- Test understanding (predict, apply, compare), not just definitions.
- Use only facts consistent with the concept summaries.`;

  const out = await callGeminiJson([textPart(prompt)], { temperature: 0.6 });
  return validateQuiz(out, conceptIds);
}

// ---------------------------------------------------------------------------
// TASK 3: Analyse quiz results and find areas of focus
// ---------------------------------------------------------------------------

/**
 * Scores are computed in plain code (reliable). Gemini only writes the
 * human-friendly interpretation from those facts.
 *
 * @param {{ concepts: Array, quiz: {questions:Array}, answers: Record<string, number> }} input
 *   answers maps questionId -> chosen option index
 */
export async function analyzeQuizResult({ concepts, quiz, answers }) {
  assert(quiz?.questions?.length, "quiz is required");
  assert(answers && typeof answers === "object", "answers are required");

  // 1) Deterministic scoring per concept.
  const perConcept = {};
  const wrongDetails = [];
  for (const q of quiz.questions) {
    const chosen = answers[q.id];
    const correct = chosen === q.correctIndex;
    const bucket = (perConcept[q.conceptId] ||= { asked: 0, correct: 0 });
    bucket.asked += 1;
    if (correct) bucket.correct += 1;
    else if (Number.isInteger(chosen) && q.options[chosen] !== undefined) {
      wrongDetails.push({
        conceptId: q.conceptId,
        question: q.prompt,
        chosen: q.options[chosen],
        correctAnswer: q.options[q.correctIndex],
        revealedMisconception: q.optionMisconceptions?.[chosen] || null,
      });
    }
  }

  const titleById = Object.fromEntries(concepts.map((c) => [c.id, c.title]));
  const scores = Object.entries(perConcept).map(([conceptId, s]) => ({
    conceptId,
    title: titleById[conceptId] || conceptId,
    asked: s.asked,
    correct: s.correct,
    percent: Math.round((s.correct / s.asked) * 100),
  }));
  const overallPercent = Math.round(
    (scores.reduce((n, s) => n + s.correct, 0) /
      Math.max(1, scores.reduce((n, s) => n + s.asked, 0))) * 100
  );

  // Nothing wrong -> no need to call the AI.
  if (wrongDetails.length === 0) {
    return {
      overallPercent,
      scores,
      focusAreas: [],
      summary: "Great work! No gaps found in this quiz.",
      nextSteps: ["Move on to the next topic or try harder questions."],
    };
  }

  // 2) Gemini interprets the mistakes.
  const prompt = `
A learner took a diagnosis quiz. Interpret their mistakes kindly and specifically.

Scores per concept: ${JSON.stringify(scores)}
Mistakes: ${JSON.stringify(wrongDetails)}

Return ONLY JSON in exactly this shape:
{
  "summary": "2 encouraging sentences",
  "focusAreas": [
    {
      "conceptId": "c1",
      "priority": 1,
      "suspectedMisconception": "what the learner probably believes",
      "evidence": "which answers suggest this",
      "howToFix": "one concrete suggestion"
    }
  ],
  "nextSteps": ["short action 1", "short action 2"]
}

Rules:
- Only include concepts that appear in the mistakes. priority 1 = most urgent.
- Say "probably" or "may" because this is an inference, not a certainty.
- Be encouraging, never judgmental.`;

  const ai = await callGeminiJson([textPart(prompt)], { temperature: 0.5 });

  const known = new Set(concepts.map((c) => c.id));
  const focusAreas = (ai.focusAreas || [])
    .filter((f) => known.has(f.conceptId))
    .map((f) => ({ ...f, title: titleById[f.conceptId] }))
    .sort((a, b) => (a.priority || 9) - (b.priority || 9));

  return {
    overallPercent,
    scores,
    focusAreas,
    summary: ai.summary || "",
    nextSteps: Array.isArray(ai.nextSteps) ? ai.nextSteps : [],
  };
}
const animationSchema = JSON.parse(readFileSync(new URL("./visualSchema.json", import.meta.url), "utf8"));
const validateAnimationSchema = new Ajv2020().compile(animationSchema);
const ANIMATION_TIMEOUT_MS = 45_000;
const LEGACY_ANIMATION_MODEL = "gemini-2.5-flash";
const REPLACEMENT_ANIMATION_MODEL = "gemini-3.5-flash-lite";
const RPC_STATUSES = new Set([
  "INVALID_ARGUMENT", "UNAUTHENTICATED", "PERMISSION_DENIED", "NOT_FOUND",
  "FAILED_PRECONDITION", "RESOURCE_EXHAUSTED", "DEADLINE_EXCEEDED",
  "ABORTED", "INTERNAL", "UNAVAILABLE", "UNKNOWN", "UNIMPLEMENTED",
]);
const RPC_REASONS = new Set([
  "API_KEY_INVALID", "API_KEY_EXPIRED", "API_KEY_SERVICE_BLOCKED",
  "API_KEY_HTTP_REFERRER_BLOCKED", "API_KEY_IP_ADDRESS_BLOCKED", "SERVICE_DISABLED",
  "ACCESS_TOKEN_TYPE_UNSUPPORTED", "RATE_LIMIT_EXCEEDED", "QUOTA_EXCEEDED",
  "MODEL_NOT_FOUND", "MODEL_OR_RESOURCE", "BILLING_DISABLED", "CONSUMER_INVALID",
]);
const FINISH_REASONS = new Set([
  "STOP", "MAX_TOKENS", "SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT",
  "SPII", "MALFORMED_FUNCTION_CALL", "OTHER",
]);
const BLOCK_REASONS = new Set(["SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT", "IMAGE_SAFETY", "OTHER"]);

export class AnimationGenerationError extends Error {
  constructor(status, message, diagnostic) {
    super(message);
    this.status = status;
    this.diagnostic = diagnostic;
  }
}

function animationUpstreamError(response, data) {
  const error = data?.error;
  const upstreamStatus = response.status;
  const diagnostic = {
    stage: "upstream_http",
    upstreamStatus,
    upstreamCode: Number.isInteger(error?.code) && error.code >= 0 && error.code <= 599 ? error.code : undefined,
    upstreamError: RPC_STATUSES.has(error?.status) ? error.status : undefined,
    upstreamReason: Array.isArray(error?.details)
      ? error.details.find((detail) => RPC_REASONS.has(detail?.reason))?.reason
      : undefined,
  };

  if (upstreamStatus === 429 || diagnostic.upstreamError === "RESOURCE_EXHAUSTED") {
    return new AnimationGenerationError(429, "The animation provider rate limit was reached. Try again later.", diagnostic);
  }
  const message = upstreamStatus === 404
    ? "The configured animation model is unavailable."
    : "The animation provider could not generate a lesson.";
  return new AnimationGenerationError(502, message, diagnostic);
}

async function requestAnimationOutput(parts, { model, apiKey, signal }) {
  // Newer Gemini models no longer accept custom sampling parameters.
  const response = await requestGemini(parts, { model: encodeURIComponent(model), apiKey, signal });
  let data;
  try {
    data = await response.json();
  } catch (error) {
    signal.throwIfAborted();
    if (response.ok) {
      throw new AnimationGenerationError(502, "Gemini returned invalid animation JSON.", {
        stage: error instanceof SyntaxError ? "upstream_json" : "upstream_body",
        upstreamStatus: response.status,
      });
    }
  }
  if (!response.ok) throw animationUpstreamError(response, data);

  const candidate = data?.candidates?.[0];
  const partsFromCandidate = candidate?.content?.parts;
  const text = Array.isArray(partsFromCandidate)
    ? partsFromCandidate.map((part) => part?.thought !== true && typeof part?.text === "string" ? part.text : "").join("").trim()
    : "";
  const diagnostic = {
    upstreamStatus: response.status,
    finishReason: FINISH_REASONS.has(candidate?.finishReason) ? candidate.finishReason : undefined,
    blockReason: BLOCK_REASONS.has(data?.promptFeedback?.blockReason) ? data.promptFeedback.blockReason : undefined,
  };
  if (!text) {
    throw new AnimationGenerationError(502, "The animation provider could not generate a lesson.", {
      stage: "upstream_candidate", ...diagnostic,
    });
  }
  try {
    // Strip only a whole-response fence so fences within JSON strings survive.
    const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    return JSON.parse(fenced ? fenced[1] : text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new AnimationGenerationError(502, "Gemini returned invalid animation JSON.", {
      stage: "lesson_json", ...diagnostic,
    });
  }
}

const EXAMPLE_ANIMATION_LESSON = {
  conceptId: "linked-list-insertion",
  title: "A New Link in the Chain",
  description:
    "Insert node X between A and B in a singly linked list without losing the rest of the chain.",
  renderer: "svg",
  steps: [
    {
      description: "A is the head. Follow A.next to B. B.next is null, so B is the last node.",
      duration: 4300,
      objects: [
        {
          id: "head",
          type: "text",
          position: { x: 180, y: 161 },
          dimensions: { fontSize: 17 },
          color: "#304d35",
          label: "HEAD",
        },
        {
          id: "node-a",
          type: "rectangle",
          position: { x: 180, y: 232 },
          dimensions: { width: 110, height: 58 },
          color: "#83ad62",
          label: "A",
        },
        {
          id: "node-b",
          type: "rectangle",
          position: { x: 615, y: 232 },
          dimensions: { width: 110, height: 58 },
          color: "#83ad62",
          label: "B",
        },
        {
          id: "b-next",
          type: "arrow",
          position: { x: 671, y: 232 },
          dimensions: { dx: 45, dy: 0, strokeWidth: 5 },
          color: "#304d35",
        },
        {
          id: "null",
          type: "text",
          position: { x: 746, y: 232 },
          dimensions: { fontSize: 17 },
          color: "#304d35",
          label: "NULL",
        },
        {
          id: "a-next",
          type: "arrow",
          position: { x: 238, y: 232 },
          dimensions: { dx: 318, dy: 0, strokeWidth: 5 },
          color: "#304d35",
          label: "A.next",
        },
        {
          id: "note",
          type: "text",
          position: { x: 400, y: 365 },
          dimensions: { fontSize: 19 },
          color: "#304d35",
          label: "Start with A -> B -> null",
        },
      ],
    },
  ],
};

function validateAnimationLesson(lesson) {
  if (!validateAnimationSchema(lesson)) {
    // Schema paths and keywords contain no generated values.
    const issues = validateAnimationSchema.errors.slice(0, 3).map(({ instancePath, keyword, params }) => ({
      path: instancePath || "/",
      keyword,
      ...(keyword === "required" ? { missingProperty: params.missingProperty } : {}),
    }));
    throw new AnimationGenerationError(502, "Gemini returned a lesson that does not match the animation schema.", {
      stage: "lesson_schema", upstreamStatus: 200, issues,
    });
  }

  const typesById = new Map();
  for (const [stepIndex, step] of lesson.steps.entries()) {
    const stepIds = new Set();
    for (const [objectIndex, { id, type }] of step.objects.entries()) {
      if (stepIds.has(id) || (typesById.has(id) && typesById.get(id) !== type)) {
        throw new AnimationGenerationError(502, "Gemini returned a lesson with inconsistent object IDs.", {
          stage: "lesson_object_ids", upstreamStatus: 200,
          path: `/steps/${stepIndex}/objects/${objectIndex}`,
          rule: stepIds.has(id) ? "unique_id_within_step" : "stable_type_across_steps",
        });
      }
      stepIds.add(id);
      typesById.set(id, type);
    }
  }

  return lesson;
}

/**
 * Single function for Lynn's Knowledge Forest SVG animation lesson contract.
 * @param {{ question: string, conceptId?: string, context?: string }} input
 */
export async function generateAnimationLesson({ question, conceptId = "", context = "" }) {
  if (typeof question !== "string" || !question.trim()) {
    throw new AnimationGenerationError(400, "question string is required.");
  }
  if (typeof conceptId !== "string" || (conceptId && !conceptId.trim()) ||
      [...conceptId].length > animationSchema.properties.conceptId.maxLength) {
    throw new AnimationGenerationError(400, "conceptId must be a non-blank string of up to 80 characters when supplied.");
  }
  if (typeof context !== "string") {
    throw new AnimationGenerationError(400, "context must be a string when supplied.");
  }
  const apiKey = getEnv("GEMINI_API_KEY")?.trim();
  if (!apiKey) {
    throw new AnimationGenerationError(503, "Animation generation is not configured.", { stage: "configuration" });
  }

  const prompt = `
Generate one standalone Knowledge Forest animation lesson JSON on an 800 x 450 viewBox.
Return ONLY valid JSON matching the schema and example.

Requirements:
- "renderer" must be "svg".
- Keep coordinates comfortably inside x in [40, 760] and y in [40, 410] for clean framing on an 800 x 450 canvas.
- Reuse the same object "id" and "type" across steps whenever an element moves, changes color/highlight, or animates.
- Object "id" must match ^[A-Za-z][A-Za-z0-9_-]{0,63}$ and be unique within each step.
- Object "color" must be a 6-digit hex string like "#83ad62".
- "text" objects must include "label" and dimensions.fontSize.
- "circle" uses dimensions.radius; "rectangle" uses dimensions.width and dimensions.height; "line" and "arrow" use dimensions.dx, dimensions.dy, and dimensions.strokeWidth.

${conceptId ? `Requested conceptId: ${conceptId}\n` : ""}Question:
${question}
${context ? `\nContext:\n${context}\n` : ""}
JSON Schema:
${JSON.stringify(animationSchema)}

Example Output:
${JSON.stringify(EXAMPLE_ANIMATION_LESSON)}
`;

  const signal = AbortSignal.timeout(ANIMATION_TIMEOUT_MS);
  const configuredModel = getEnv("GEMINI_MODEL")?.trim().replace(/^models\//, "") || DEFAULT_MODEL;
  const parts = [textPart(prompt)];
  let out;
  try {
    try {
      out = await requestAnimationOutput(parts, { model: configuredModel, apiKey, signal });
    } catch (error) {
      if (configuredModel !== LEGACY_ANIMATION_MODEL || !(error instanceof AnimationGenerationError) ||
          error.status !== 502 || error.diagnostic?.stage !== "upstream_http" ||
          error.diagnostic.upstreamStatus !== 404) {
        throw error;
      }
      signal.throwIfAborted();
      console.warn("[POST /api/animation]", JSON.stringify({
        ...error.diagnostic,
        stage: "legacy_model_fallback",
        replacementModel: REPLACEMENT_ANIMATION_MODEL,
      }));
      out = await requestAnimationOutput(parts, { model: REPLACEMENT_ANIMATION_MODEL, apiKey, signal });
    }
    signal.throwIfAborted();
  } catch (error) {
    if (signal.aborted) {
      throw new AnimationGenerationError(504, "Animation generation timed out. Try again.", { stage: "upstream_timeout" });
    }
    if (error instanceof AnimationGenerationError) throw error;
    throw new AnimationGenerationError(502, "The animation provider could not generate a lesson.", { stage: "upstream_transport" });
  }

  if (conceptId && out && typeof out === "object" && !Array.isArray(out)) {
    out.conceptId = conceptId;
  }
  return validateAnimationLesson(out);
}
// ---------------------------------------------------------------------------
// Optional: one router so a single backend endpoint can call everything.
// Usage: handleRequest({ action: "extractPdfInfo", pdfBase64: "..." })
// ---------------------------------------------------------------------------

export async function handleRequest(body) {
  switch (body?.action) {
    case "extractPdfInfo": return extractPdfInfo(body);
    case "generateDiagnosisQuiz": return generateDiagnosisQuiz(body);
    case "analyzeQuizResult": return analyzeQuizResult(body);
    case "generateReels": return generateReels(body);
    default: throw new Error(`Unknown action: ${body?.action}`);
  }
}
