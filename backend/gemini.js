import {auditPrompt,checkAudit,auditSchema} from './animationAudit.js';
import {mechanicsPlan} from '../frontend/animations/mechanics.js';
import {plannerPrompt,compileHybridPlan,availableReference} from "./hybridAnimation.js";
import {normalizeDirectLesson} from "./directAnimation.js";
import {hasMeaningfulDiagram} from "../frontend/animations/templateContract.js";
import {forestPalette,applyForestPalette} from '../frontend/animations/forestPalette.js';
import {diagramKinds} from "../frontend/animations/templateContract.js";
import {compileTemplate,curatedTemplate,fallbackLesson,matchesTopic,checkDiagramGrounding,normalizeTeachingPlan} from "./templateAnimations.js";
import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import { cubicInflectionLesson, polarRoseAreaLesson } from "./mathAnimations.js";
import { finiteLimitLesson } from "./limitAnimations.js";
import { lessonQualityIssue } from "../frontend/animations/lessonQuality.js";

/**
 * gemini.js — all Gemini API work in ONE file.
 *
 * Exports:
 *   1. extractPdfInfo({ pdfBase64 })            -> knowledge points (tree)
 *   2. generateDiagnosisQuiz({ concepts })      -> quiz that exposes misconceptions
 *   3. diagnoseWrongAnswers({ mistakes, concepts }) -> areas of focus
 *   4. generateAnimationLesson({ question, conceptId, context }) -> SVG lesson spec
 *
 * Set the secret GEMINI_API_KEY. Never put the key in front-end code.
 * Model names change often: set GEMINI_MODEL or edit DEFAULT_MODEL after
 * checking Google's models page.
 */

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// ---------------------------------------------------------------------------
// Core helper: one place that talks to Gemini
// ---------------------------------------------------------------------------

function getEnv(name) {
  if (typeof Deno !== "undefined" && Deno.env) return Deno.env.get(name);
  if (typeof process !== "undefined" && process.env) return process.env[name];
  return undefined;
}

export function getGeminiModel() {
  return getEnv("GEMINI_MODEL")?.trim().replace(/^models\//, "") || DEFAULT_MODEL;
}

function parseGeminiJson(text) {
  // Strip only a whole-response fence so fences within JSON strings survive.
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return JSON.parse(fenced ? fenced[1] : trimmed);
}

function requestGemini(parts, { model, apiKey, signal, responseJsonSchema }) {
  return fetch(`${API_BASE}/${model}:generateContent`, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { responseMimeType: "application/json", responseJsonSchema },
    }),
  });
}

/**
 * Calls Gemini and returns parsed JSON.
 * parts: array of Gemini "parts" (text and/or inline_data).
 * Retries at most once, including when a parsed quiz fails validation.
 */
async function callGeminiJson(parts, { responseJsonSchema, validate = value => value } = {}) {
  const apiKey = getEnv("GEMINI_API_KEY")?.trim();
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY secret");
  const model = encodeURIComponent(getGeminiModel());

  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await requestGemini(parts, { model, apiKey, responseJsonSchema });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);

      let data;
      try {
        data = await res.json();
      } catch {
        throw new Error("Gemini returned an invalid response.");
      }
      const text = candidateText(data?.candidates?.[0]);
      if (!text) throw new Error("Gemini returned no text");
      let parsed;
      try {
        parsed = parseGeminiJson(text);
      } catch {
        throw new Error("Gemini returned invalid JSON.");
      }
      return validate(parsed);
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

function candidateText(candidate) {
  const parts = candidate?.content?.parts;
  return Array.isArray(parts)
    ? parts.map((part) => part?.thought !== true && typeof part?.text === "string" ? part.text : "").join("").trim()
    : "";
}

const QUIZ_QUESTION_PROPERTIES = {
  conceptId: { type: "string" },
  prompt: { type: "string" },
  options: { type: "array", minItems: 4, maxItems: 4, items: { type: "string" } },
  correctIndex: { type: "integer", minimum: 0, maximum: 3 },
  optionMisconceptions: {
    type: "array", minItems: 4, maxItems: 4, items: { type: ["string", "null"] },
  },
  explanation: { type: "string" },
};

const QUIZ_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        properties: QUIZ_QUESTION_PROPERTIES,
        required: Object.keys(QUIZ_QUESTION_PROPERTIES),
        additionalProperties: false,
      },
    },
  },
  required: ["questions"],
  additionalProperties: false,
};

const isNonBlank = (value) => typeof value === "string" && value.trim().length > 0;

function validateQuiz(out, conceptIds, questionsPerConcept) {
  assert(out && Array.isArray(out.questions) && out.questions.length > 0, "no questions");
  const counts = new Map();
  const questions = out.questions.map((q, index) => {
    const number = index + 1;
    assert(q && typeof q === "object" && !Array.isArray(q), `question ${number} must be an object`);
    const { question: legacyPrompt, ...fields } = q;
    const prompt = isNonBlank(q.prompt) ? q.prompt : legacyPrompt;
    assert(isNonBlank(prompt), `question ${number} missing prompt`);
    assert(conceptIds.has(q.conceptId), `question ${number} has an unknown conceptId`);
    assert(Array.isArray(q.options) && q.options.length === 4 && q.options.every(isNonBlank),
      `question ${number} needs four non-empty options`);
    assert(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length,
      `question ${number} has an invalid correctIndex`);
    const tags = Array.isArray(q.optionMisconceptions) && q.optionMisconceptions.length === q.options.length
      ? q.optionMisconceptions : [];
    counts.set(q.conceptId, (counts.get(q.conceptId) ?? 0) + 1);
    return {
      ...fields,
      id: `q${number}`,
      prompt: prompt.trim(),
      optionMisconceptions: q.options.map((_, choice) =>
        choice !== q.correctIndex && isNonBlank(tags[choice]) ? tags[choice] : null),
    };
  });
  assert([...conceptIds].every((id) => counts.get(id) === questionsPerConcept),
    `expected ${questionsPerConcept} questions per concept`);
  return { questions };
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
  "title": "title of the pdf",
  "subject": "broad academic subject",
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
- Use a broad, consistent English subject name (e.g. Computer Science, Physics, Mathematics, Biology), not the document title.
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
  assert(Number.isSafeInteger(questionsPerConcept) && questionsPerConcept > 0, "invalid questionsPerConcept");
  const conceptIds = new Set(concepts.map((c) => String(c.id)));

  const slim = concepts.map(({ id, title, summary }) => ({ id: String(id), title, summary }));

  const prompt = `
Create a DIAGNOSIS quiz. The goal is not just to score the learner but to find
WHY they get things wrong.

Concepts (JSON):
${JSON.stringify(slim)}

Rules:
- Return one JSON object with a questions array and exactly ${questionsPerConcept} questions per concept.
- Copy the supplied concept's string id into conceptId. The API assigns question IDs.
- Put the complete, non-empty question text in the prompt field.
- Write all mathematical, physical and chemical notation in readable Unicode academic symbols: π, ∫, ∑, √, θ, λ, Δ, x², v₀, m/s², H₂O, CO₂, →, ≤, ≠. Never spell formulas out as pi, integral(...), sqrt(...), or use * for multiplication. Preserve exact programming syntax in code questions. Do not invent missing bounds or values.
- Use exactly 4 options per question.
- correctIndex must be a zero-based integer (0, 1, 2, or 3).
- optionMisconceptions must have exactly 4 entries.
- The correct option's misconception must be null.
- Each incorrect option must represent a different plausible misconception.
- Include a concise worked explanation of the correct answer, with the underlying rule, formula, or concrete reasoning, not a restatement of the answer. The explanation will be saved for later revision.
- Use only facts consistent with the concept summaries.`;

  return callGeminiJson([textPart(prompt)], {
    responseJsonSchema: QUIZ_RESPONSE_SCHEMA,
    validate: (out) => validateQuiz(out, conceptIds, questionsPerConcept),
  });
}

// ---------------------------------------------------------------------------
// TASK 3: Analyse quiz results and find areas of focus
// ---------------------------------------------------------------------------
/**
 * Asks Gemini why the learner's wrong answers are incorrect compared to the right answers.
 * Assumes `callGeminiJson` and `textPart` already exist in gemini.js.
 *
 * @param {{ mistakes: Array, concepts?: Array }} input
 */
export async function diagnoseWrongAnswers({ mistakes, concepts = [] }) {
  if (!Array.isArray(mistakes)) {
    throw new Error("mistakes must be an array");
  }

  if (mistakes.length === 0) {
    return {
      summary: "Great job—every answer was right!",
      diagnoses: [],
    };
  }

  const titleById = Object.fromEntries(
    concepts.map((c) => [String(c.id), c.title])
  );

  const slimMistakes = mistakes.map((m) => ({
    questionId: m.questionId,
    conceptId: m.conceptId,
    conceptTitle: m.conceptId ? titleById[String(m.conceptId)] || m.conceptId : null,
    question: m.question,
    wrongAnswer: m.wrongAnswer,
    correctAnswer: m.correctAnswer,
    revealedMisconception: m.revealedMisconception || null,
  }));

  const prompt = `
Explain why each wrong answer is incorrect compared to the correct answer.

Mistakes (JSON):
${JSON.stringify(slimMistakes)}

Return ONLY JSON in this exact shape:
{
  "summary": "2 brief, encouraging sentences summarizing the main error pattern",
  "diagnoses": [
    {
      "questionId": "q1",
      "conceptId": "c1",
      "wrongAnswer": "what the user picked",
      "correctAnswer": "the right answer",
      "whyWrong": "clear 1-2 sentence explanation of why the wrong answer fails and what the learner may be thinking",
      "howToFix": "one short tip to get it right next time"
    }
  ]
}

Rules:
- Include one diagnosis object for every item in Mistakes.
- Use "may" or "probably" when guessing the learner's reasoning.
- Keep tone helpful and non-judgmental.`;

  const out = await callGeminiJson([textPart(prompt)]);

  return {
    summary: typeof out?.summary === "string" ? out.summary : "",
    diagnoses: Array.isArray(out?.diagnoses) ? out.diagnoses : [],
  };
}
//For the animation
const animationSchema = JSON.parse(readFileSync(new URL("../frontend/animations/visualSchema.json", import.meta.url), "utf8"));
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

async function requestAnimationOutput(parts, { model, apiKey, signal, responseJsonSchema }) {
  // Newer Gemini models no longer accept custom sampling parameters.
  const response = await requestGemini(parts, { model: encodeURIComponent(model), apiKey, signal, responseJsonSchema });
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
  const text = candidateText(candidate);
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
    return parseGeminiJson(text);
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
  // Unlabeled shapes do not need a label. Keep required text labels subject to validation.
  if (Array.isArray(lesson?.steps)) {
    for (const step of lesson.steps) {
      if (!Array.isArray(step?.objects)) continue;
      for (const object of step.objects) {
        if (object?.type !== "text" && typeof object?.label === "string" && !object.label.trim()) {
          delete object.label;
        }
      }
    }
  }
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
export async function generateAnimationLesson({ question, conceptId = "", context = "", engine }) {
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
  if(engine==="hybrid")return generateHybridAnimation({question,conceptId,context});
  if(engine==="direct")return generateDirectAnimation({question,conceptId,context});
  const computed = finiteLimitLesson({ question, conceptId, context }) || polarRoseAreaLesson({ question, conceptId, context }) || cubicInflectionLesson({ question, conceptId, context });
  if (computed) {
    const requestedTitle = question.match(/^Explain (.+?) in a short visual lesson/i)?.[1];
    if (requestedTitle && requestedTitle.length <= 100) computed.title = requestedTitle;
    return validateAnimationLesson(engine === "v3" ? {...computed,engine:"v3",presentation:"computed"} : computed);
  }
  if (engine === "v3") return generateTemplateV3({question,conceptId,context});
  const apiKey = getEnv("GEMINI_API_KEY")?.trim();
  if (!apiKey) {
    throw new AnimationGenerationError(503, "Animation generation is not configured.", { stage: "configuration" });
  }

  const prompt = `
Generate one standalone Knowledge Forest animation lesson JSON on an 800 x 450 viewBox.
Return ONLY valid JSON matching the schema and example.

Requirements:
- "renderer" must be "svg".
- Coordinates are CENTER points for rectangles, circles and text; width/height extend equally in both directions. Line/arrow coordinates are the START and dx/dy are relative to it. Polyline points are relative to its position.
- Keep ALL geometry extents and text within x [30,770], y [30,420]. Keep labels at least 35 pixels apart vertically or separate them horizontally. Put explanatory sentences such as mistakes and corrections only in step.description, not on the diagram. Use a dedicated diagram area and separate caption area. Avoid overlapping labels, shapes, or edges. Never use a giant filled rectangle as a background or to cover existing elements.
- Write all mathematical, physical and chemical notation in readable Unicode academic symbols: π, ∫, ∑, √, θ, λ, Δ, x², v₀, m/s², H₂O, CO₂, →, ≤, ≠. Never spell formulas out as pi, integral(...), sqrt(...), or use * for multiplication. Preserve exact programming syntax in code questions. Do not invent missing bounds or values.
- Do not draw answer comparison cards inside the graph. Use the optional step.formula for equations displayed outside the diagram, and step.description for explanations, including wrong answers. Every graph lesson must keep the actual plotted curve in its final step.
- Ground every step in the exact selected concept and original quiz question; do not switch topics or reuse the example topic. For graph-based mathematics, plot the actual function with correctly computed points, axis labels, and relevant markers in EVERY frame; never show empty axes. For algebraic or symbolic problems, use a step-by-step formula walkthrough instead of an irrelevant coordinate system. For physics show the actual quantities and motion; for chemistry actual structures or reactions; for CS actual data/algorithm state; for humanities a relevant timeline, map, or relationship. Verify logic and final answer against the question, not just the example. Use short formulas and fontSize 16–24; longer explanations belong in step.description.
- Polyline dimensions contain points (2–128 {x,y} relative coordinates) and strokeWidth (1–30). Use stable IDs when animating; leave fillOpacity unset unless highlighting a genuinely closed region.
- Aim for 3–4 meaningful steps, one new visual idea per step. Use only essential objects (usually 4–8 per step); use around 12–32 curve points when sufficient for accuracy. Keep text brief and visibly separate. Add more only if required for a correct explanation.
- Reuse the same object "id" and "type" across steps whenever an element moves, changes color/highlight, or animates.
- Object "id" must match ^[A-Za-z][A-Za-z0-9_-]{0,63}$ and be unique within each step.
- Object "color" must be a 6-digit hex string like "#83ad62".
- "text" objects must include "label" and dimensions.fontSize.
- Every label must contain visible text. Omit "label" entirely for unlabeled shapes.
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
  const configuredModel = getGeminiModel();
  const parts = [textPart(prompt)];
  let out;
  let activeModel = configuredModel;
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
      activeModel = REPLACEMENT_ANIMATION_MODEL;
      out = await requestAnimationOutput(parts, { model: activeModel, apiKey, signal });
    }
    signal.throwIfAborted();
  } catch (error) {
    if (signal.aborted) {
      throw new AnimationGenerationError(504, "Animation generation timed out. Try again.", { stage: "upstream_timeout" });
    }
    if (error instanceof AnimationGenerationError) throw error;
    throw new AnimationGenerationError(502, "The animation provider could not generate a lesson.", { stage: "upstream_transport" });
  }

  const check = (raw) => {
    if (conceptId && raw && typeof raw === "object" && !Array.isArray(raw)) raw.conceptId = conceptId;
    return validateAnimationLesson(raw);
  };
  let validated = check(out);
  let issue = lessonQualityIssue(validated, question, context);
  if (issue) {
    // A single repair within the original timeout; never publish a known-bad lesson.
    try {
      const repair = [textPart(prompt + "\nQUALITY CHECK FAILED: " + issue + ". Generate a corrected full lesson; every frame must explain the selected topic.")];
      validated = check(await requestAnimationOutput(repair, { model: activeModel, apiKey, signal }));
      issue = lessonQualityIssue(validated, question, context);
    } catch (error) {
      if(signal.aborted) throw new AnimationGenerationError(504, "Animation generation timed out. Try again.", {stage:"upstream_timeout"});
      throw new AnimationGenerationError(502, "A clear visual lesson could not be generated. Please retry.", {stage:"lesson_visual_quality"});
    }
    if(issue) throw new AnimationGenerationError(502, "A clear visual lesson could not be generated. Please retry.", {stage:"lesson_visual_quality"});
  }
  return validated;
}
// One universal planning request chooses a typed simulation or a custom
// storyboard. If Gemini is unavailable, verified models still work.
// Temporary provider errors do not invalidate already computed geometry.
// Retry the expensive independent review on the same candidate once, rather
// than throwing away the generated scene and requesting a different one.
async function auditGeneratedCandidate(input,raw,candidate,{model,apiKey,signal}){
 const parts=[textPart(auditPrompt(input,raw,candidate))];
 for(let attempt=0;attempt<2;attempt++){
  try{
   const verdict=await requestAnimationOutput(parts,{model,apiKey,responseJsonSchema:auditSchema,signal:AbortSignal.any([signal,AbortSignal.timeout(11000)])});
   checkAudit(verdict);return;
  }catch(error){
   if(attempt||signal.aborted||![429,502,503,504].includes(error?.diagnostic?.upstreamStatus))throw error;
   console.warn("[animation-hybrid] audit provider busy; retrying the same scene");
   await new Promise(resolve=>setTimeout(resolve,750));
  }
 }
}
async function generateHybridAnimation(input){
 const apiKey=getEnv("GEMINI_API_KEY")?.trim();
 const {reference,required}=availableReference(input);
 const exactMechanics=mechanicsPlan(input);
 const computed=finiteLimitLesson(input)||polarRoseAreaLesson(input)||cubicInflectionLesson(input);
 const computedResult=()=> {
  const title=input.question.match(/^Explain (.+?) in a short visual lesson/i)?.[1];
  if(title)computed.title=title.slice(0,100);
  return {...applyForestPalette(validateAnimationLesson(computed)),engine:"direct",presentation:"generated",fallback:false};
 };
 const prompt=plannerPrompt(input,required);
 const signal=AbortSignal.timeout(48000);
 let model=getGeminiModel(),reason="",phase="generation";
 if(apiKey)for(let i=0;i<(exactMechanics?1:3)&&!signal.aborted;i++){
  try{
   phase="generation";
   const raw=await requestAnimationOutput([textPart(prompt+(i?"\nRepair instructions from validation: "+reason+". Return a new complete plan and scene that resolves these specific issues. If a predefined model cannot show the required relationship, switch to the custom storyboard. Prefer a few accurate moving shapes and curves over a complex diagram; keep each stage complete.":""))],{model,apiKey,signal:AbortSignal.any([signal,AbortSignal.timeout(exactMechanics?6500:12000)])});
   if(exactMechanics)return validateAnimationLesson(reference);
   // Exact analytic laws are calculated locally and cannot be overridden.
   if(computed&&matchesTopic(input,raw))return computedResult();
   phase="scene_validation";
   const candidate=validateAnimationLesson(compileHybridPlan(raw,input,{reference}));
   // Use a fresh request: it solves the quiz independently, reviews the
   // actual generated geometry and supplies precise feedback on failure.
   phase="independent_review";
   await auditGeneratedCandidate(input,raw,candidate,{model,apiKey,signal});
   return candidate;
  }catch(error){
   reason=error?.diagnostic?.stage||String(error?.message||"Invalid visual plan").slice(0,1500);
   const status=error?.diagnostic?.upstreamStatus;
   console.warn("[animation-hybrid]",JSON.stringify({attempt:i+1,phase,stage:error?.diagnostic?.stage||"validation",status,code:reason.startsWith("Independent review:")?"rejected_content":reason.startsWith("Independent visual review")?"invalid_verdict":reason.startsWith("Expected")?"invalid_format":reason.startsWith("Every stage")?"invalid_scene":reason.startsWith("Non-finite")?"invalid_math":reason.startsWith("Plan does not match")?"topic_mismatch":"other"}));
   if(status===401||status===403)break;
   // Never switch a current model to a retired endpoint on rate limits.
   if(status===404&&model!==REPLACEMENT_ANIMATION_MODEL)model=REPLACEMENT_ANIMATION_MODEL;
   if([429,503,502,504].includes(status)&&!signal.aborted&&i<2&&!exactMechanics)await new Promise(resolve=>setTimeout(resolve,(status===429?3500:650)*(i+1)));
  }
 }
 if(computed)return computedResult();
 if(reference&&hasMeaningfulDiagram(reference))return validateAnimationLesson(reference);
 // Do not display an unverified AI diagram or mark it reviewed.
 return validateAnimationLesson(fallbackLesson(input));
}

// Direct Gemini storyboard: arbitrary safe SVG primitives, not fixed templates.
async function generateDirectAnimation(input){
  const apiKey=getEnv("GEMINI_API_KEY")?.trim();
  if(!apiKey)throw new AnimationGenerationError(503,"Animation generation is not configured.",{stage:"configuration"});
  // A compact contract avoids the provider's earlier complex-schema rejection.
  // Gemini chooses shapes, geometry and motion; the existing renderer owns style.
  const prompt=`Create an educational animated SVG storyboard for the EXACT quiz question and selected concept. Return only valid JSON, no Markdown or code. Use this contract:
{"conceptId":"id","title":"concept title","description":"concise overview","renderer":"svg","steps":[{"description":"specific reasoning for the frame","formula":"optional equation, omit if not useful","duration":4000,"objects":[{"id":"stable_id","type":"circle","position":{"x":180,"y":190},"dimensions":{"radius":18},"color":"#497957","label":"optional short label"}]}]}
This is a FORMAT example only; do not repeat the sample circle unless relevant. Each step is a complete scene with 3–6 distinct frames. Draw real figures for the question rather than text cards or flowcharts of answering a quiz.
Allowed object types and exact dimensions: circle {radius}; rectangle {width,height}; line and arrow {dx,dy,strokeWidth}; polyline {points:[{x,y}],strokeWidth, optional fillOpacity}; text {fontSize} with required label. Object position x,y is center for circle/rectangle/text and start for lines/arrows/polylines. Relative coordinates for line/arrow/polyline. Optional rotation and highlight. Reuse a stable id and type across frames to animate movement and transformations. Use a moving object or varying geometry when the concept is dynamic. Show axes, labeled curves, actual physical vectors, structures or algorithm state where relevant; avoid empty axes and arbitrary geometry. For physics calculate positions from the actual quantities and physical law; for functions calculate graph samples and key values; for math show correct notation. Verify each frame against the original question and correct answer. If source quantities are missing, explicitly label illustrative assumptions. Never invent missing question facts.
Canvas 800×450. Keep shapes and labels inside x=30..770, y=30..420; keep text short, readable, and separated from geometry. Use 16–24 font size, no custom fonts. The existing Lora font, forest scenery and cinema styling are provided by the website. Do not draw a background or large filled rectangles covering the scene. Only use these existing palette colors: ${forestPalette.join(", ")}. No CSS, HTML, scripts, or external assets. Put full explanations and correct/wrong reasoning in step.description or formula, not in the artwork. Do not use fabricated arrows or placeholders like Question/Your choice/Answer key. Keep the selected concept visible and every step pedagogically meaningful. Return compact JSON: total 2–6 steps, maximum 25 objects per step; use 5–80 points for curves.
Concept ID: ${input.conceptId||"generated"}
Selected concept/question: ${input.question}
Quiz context: ${input.context}`;
  const signal=AbortSignal.timeout(ANIMATION_TIMEOUT_MS);
  let model=getGeminiModel(),lastError,reason="";
  for(let i=0;i<3&&!signal.aborted;i++){
    try{
      const instruction=i? "\nREPAIR: "+reason+". Return a complete corrected SVG primitive storyboard, no template panels, no Markdown. Verify all geometry and the topic.": "";
      const raw=await requestAnimationOutput([textPart(prompt+instruction)],{model,apiKey,signal:AbortSignal.any([signal,AbortSignal.timeout(14000)])});
      if(!matchesTopic(input,raw))throw new Error("Lesson content does not match selected concept");
      const normalized=normalizeDirectLesson(raw,input);
      if(normalized.steps.length<2)throw new Error("Need at least two distinct meaningful drawn scenes");
      const spec=validateAnimationLesson(normalized);
      const issue=lessonQualityIssue(spec,input.question,input.context);
      if(issue)throw new Error(issue);
      return {...applyForestPalette(spec),engine:"direct",presentation:"generated",fallback:false};
    }catch(error){
      lastError=error;
      reason=error?.diagnostic?.issues?JSON.stringify(error.diagnostic.issues):error?.diagnostic?.stage||String(error?.message||"invalid output").slice(0,150);
      const status=error?.diagnostic?.upstreamStatus;
      if(status===503||status===404||status===429){
        model=model===REPLACEMENT_ANIMATION_MODEL?LEGACY_ANIMATION_MODEL:REPLACEMENT_ANIMATION_MODEL;
        if(!signal.aborted)await new Promise(resolve=>setTimeout(resolve,450*(i+1)));
      }
      if(status===401||status===403)break;
      console.warn("[animation-direct]",JSON.stringify({attempt:i+1,stage:error?.diagnostic?.stage||"quality",status,issues:error?.diagnostic?.issues}));
    }
  }
  // A verified mathematical simulation is preferable to an error page during an outage.
  const exactMechanics=mechanicsPlan(input);
 const computed=finiteLimitLesson(input)||polarRoseAreaLesson(input)||cubicInflectionLesson(input);
  if(computed){
    const title=input.question.match(/^Explain (.+?) in a short visual lesson/i)?.[1];
    if(title)computed.title=title.slice(0,100);
    return {...applyForestPalette(validateAnimationLesson(computed)),engine:"direct",presentation:"generated",fallback:false};
  }
  const curated=curatedTemplate(input);
  if(curated&&hasMeaningfulDiagram(curated))return validateAnimationLesson(curated);
  // For unknown topics, give Gemini one alternate semantic format, within
  // the browser's timeout. Only actual diagrams are accepted, not placeholders.
  if(!signal.aborted){
    const alternate=await generateTemplateV3(input,{maxAttempts:1,timeoutMs:8500,model});
    if(hasMeaningfulDiagram(alternate)&&!alternate.fallback)return alternate;
  }
  if(signal.aborted)throw new AnimationGenerationError(504,"Animation generation timed out.",{stage:"upstream_timeout"});
  if(lastError instanceof AnimationGenerationError)throw lastError;
  throw new AnimationGenerationError(502,"Gemini did not return a usable visual lesson.",{stage:"lesson_visual_quality"});
}

// V3 uses one small semantic response. Model output never reaches the SVG renderer.
async function generateTemplateV3(input,{maxAttempts=3,timeoutMs=38000,model:preferredModel}={}) {
  const curated=curatedTemplate(input);
  if(curated)return validateAnimationLesson(curated);
  const apiKey=getEnv("GEMINI_API_KEY")?.trim();
  if(!apiKey)return fallbackLesson(input);
  const prompt=`Teach the exact selected concept using the quiz context. Give 3–5 genuinely different concrete teaching states, not decorative labels. Return JSON only:
{"description":"short overview","steps":[{"description":"one short explanation","formula":"optional equation or code (omit if none)","panel":{"kind":"state","heading":"short step name","items":[{"label":"short name","value":"concrete value or state"}]}}]}
Allowed kinds: plot (actual Cartesian graph; panel.data = {expression:"x^2",xMin:-3,xMax:3}; expression must be the supplied function, use +,-,*,/,^ and sin/cos/tan/exp/ln/sqrt(x)), vector (matrix transformation; panel.data = {matrix:[a,b,c,d],vector:[x,y]}), motion (sliding block; panel.data = {left:5,right:8,mass:2,velocity:1,duration:2}, SI units, horizontal forces, frictionless assumption), rolling (ideal race of two distinct shapes on one incline; panel.data = {first:'disk',second:'hoop',angle:25,length:4,radius:0.25,phase:'race'}; shapes disk, hoop, sphere; phases start, race, finish; label illustrative assumptions), projectile (ideal projectile SI; data {speed:12,angle:45,height:0}; launch angle degrees), pendulum (small-angle ideal pendulum; data {length:1,amplitude:15}; amplitude 1–15 degrees), energy (frictionless gravitational slide or drop, non-rotating: data {mass:2,height:2.5,speed:0,angle:30,phase:"descend"}; phases start, descend, finish; same mass, height, speed, and angle across stages; computed energy bars and real motion), wave (travelling sinusoid; data {amplitude:0.5,wavelength:2,frequency:1}), bars (nonnegative comparable quantities with a shared unit; data {unit:"J",values:[{label:"Kinetic",amount:5},{label:"Potential",amount:10}]}), flow (general concept map/process/program structure; data {nodes:[{label:"A",detail:"optional short state"},{label:"B"}],links:[{from:0,to:1,label:"specific relationship"}],focus:1}; 2–4 nodes max 24 chars each, 1–3 links max 22 chars, zero-based indices; optional detail max 36; focus highlights a concrete state). Use flow for any concept without a dedicated model when relationships, changes, algorithm state, biological structures, chemical processes, or timelines can be shown; vary the actual nodes/links/states across frames, make specific relationships visible, not generic labels. For equations or facts that do not fit a physical simulation, use a precise explanatory flow, not imaginary movement. state (object, memory, physical quantities), sequence (algorithm or ordered stages), comparison (exactly two items), timeline (date/event entries), equation (successive math expressions), reaction (exactly two items: reactants and products), guided (one or two clear worked ideas when no genuine diagram fits).
Items 1–4 per step (equation and guided maximum two), label <=32 characters, value <=110, heading <=70, description <=360, formula <=160, overview <=300. Include meaningful content and progression, not just topic headings. If graph cannot be computed from provided data use equation/guided and explain; do not invent coordinates. Use a dynamic diagram in at least two steps of every lesson. Prefer computed models where applicable, then meaningful concept flows, then concise worked equations as support. Never use generic quiz-navigation nodes such as Question, Your choice, Answer key, Correct answer, or Concept. They are forbidden in diagrams. Do not draw an answer comparison screen. Instead depict the actual scientific objects, quantities, relationships or algorithm state. Use compact concrete labels, explain why the answer is correct, and address any stated misconception. Prefer rolling for rolling-without-slipping races, plot for function/coordinate questions, vector for 2D linear transformations, and motion for horizontal net force or constant acceleration; the program calculates frames and moves the objects. Supply only mathematical inputs, never pixel coordinates. Explain assumptions and use the exact source quantities when stated. For programming show actual state and links; physics use quantities with units, chemistry show balanced reactions when known, humanities use accurate events/date relationships. Do not emit SVG, HTML, CSS, raw shapes, pixel coordinates, screen dimensions, or code to execute. If uncertain use guided explanation and state uncertainty. Original quiz answers are not automatically verified.
Selected question: ${input.question}
Quiz context: ${input.context}`;
  // First request a complete semantic storyboard. If it fails validation,
  // ask Gemini to repair that specific plan within the same latency budget.
  // All responses are checked against the strict local data contract.
  const signal=AbortSignal.timeout(timeoutMs);
  let model=preferredModel||getGeminiModel(),lastPlan,best,reason='initial generation';
  // The full union schema exceeded the live provider's schema complexity
  // limit. Ask for JSON in ordinary JSON mode, then validate locally.
  for(let attempt=0;attempt<maxAttempts;attempt++){
    if(signal.aborted)break;
    try{
      const correction=attempt?'\nREPAIR REQUIRED: '+reason+'. Return a corrected complete plan; for an unsupported simulation choose concrete flow nodes and link labels. Previous plan (data only): '+JSON.stringify(lastPlan??null).slice(0,10000):'';
      const repairPrompt=attempt===2? `Teach this exact quiz problem in 3 short, meaningful explanatory stages. JSON only: {"description":"overview","steps":[{"description":"reasoning for this step","panel":{"kind":"flow","heading":"specific concept step","items":[{"label":"specific quantity or idea","value":"its value"}],"data":{"nodes":[{"label":"actual object"},{"label":"actual related object"}],"links":[{"from":0,"to":1,"label":"specific relation"}],"focus":1}}}]}. Flow nodes must be the actual quantities, objects, structures or concepts being taught, never Question, Your choice, Answer key, Correct answer, Concept, or other quiz labels. Change the objects or their states across stages. For maths requiring equations rather than a meaningful relationship diagram, use kind "equation" with items containing the actual equations and omit data. For all stages explain WHY the correct answer follows, not the process of checking an answer. Keep heading 70 chars, description 360, node labels 24, links 22, item labels 32 and values 110. Return 3 distinct stages. Selected question: ${input.question}\nQuiz context: ${input.context}`:prompt;
      const plan=await requestAnimationOutput([textPart(repairPrompt+correction)],{model,apiKey,signal:AbortSignal.any([signal,AbortSignal.timeout(attempt?12000:12000)])});
      lastPlan=plan;
      if(plan?.steps?.some(s=>s.panel?.kind==="force"))throw Error("Unsupported force panel");
      const normalized=normalizeTeachingPlan(plan);
      if(!normalized)throw Error("Missing three distinct explanatory steps");
      if(!matchesTopic(input,normalized))throw Error("Plan does not match the selected topic");
      const checked=checkDiagramGrounding(input,normalized);
      const result=validateAnimationLesson(compileTemplate(input,checked,{includeQuiz:false}));
      best=result;
      if(checked.steps.filter(s=>diagramKinds.includes(s.panel.kind)).length<2){
        // A legitimate text-only derivation is still usable if a second
        // attempt cannot provide a scientifically grounded illustration.
        if(attempt<2)throw Error("Fewer than two usable visual stages; add meaningful flow relationships or calculated diagrams");
      }
      return result;
    }catch(error){
      reason=error?.diagnostic?.stage||String(error?.message||'invalid plan').slice(0,180);
      const status=error?.diagnostic?.upstreamStatus;

      if(model===LEGACY_ANIMATION_MODEL&&status===404)model=REPLACEMENT_ANIMATION_MODEL;
      // Authentication or exhausted quota cannot be repaired by repeated calls.
      if(status===401||status===403||status===429)break;
      if(status===503||status===502)await new Promise(resolve=>setTimeout(resolve,350*(attempt+1)));
      console.warn('[animation-plan]',JSON.stringify({attempt:attempt+1,stage:error?.diagnostic?.stage||'validation',status,validation:status?undefined:(reason.startsWith("Plan does")?"topic":reason.startsWith("Missing")?"steps":reason.startsWith("Fewer")?"diagram_count":reason.startsWith("Invalid teaching plan")?"contract":"other")}));
    }
  }
  return best||validateAnimationLesson(fallbackLesson(input));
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
