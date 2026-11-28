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

/**
 * Calls Gemini and returns parsed JSON.
 * parts: array of Gemini "parts" (text and/or inline_data).
 * Retries once if the response is not valid JSON.
 */
async function callGeminiJson(parts, { temperature = 0.4, retries = 1 } = {}) {
  const apiKey = getEnv("GEMINI_API_KEY");
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY secret");
  const model = getEnv("GEMINI_MODEL") || DEFAULT_MODEL;

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${API_BASE}/${model}:generateContent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature,
          },
        }),
      });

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
//For the animation
const KNOWLEDGE_FOREST_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "Knowledge Forest animation lesson",
  description: "Data contract for one standalone SVG lesson on an 800 x 450 viewBox.",
  type: "object",
  properties: {
    conceptId: { type: "string", minLength: 1, maxLength: 80 },
    title: { type: "string", minLength: 1, maxLength: 100 },
    description: { type: "string", minLength: 1, maxLength: 500 },
    renderer: { const: "svg" },
    steps: {
      type: "array",
      minItems: 1,
      maxItems: 30,
      items: { $ref: "#/$defs/step" },
    },
  },
  required: ["conceptId", "title", "description", "renderer", "steps"],
  $defs: {
    position: {
      type: "object",
      properties: {
        x: { type: "number", minimum: -800, maximum: 1600 },
        y: { type: "number", minimum: -450, maximum: 900 },
      },
      required: ["x", "y"],
    },
    circleDimensions: {
      type: "object",
      properties: {
        radius: { type: "number", minimum: 1, maximum: 1600 },
      },
      required: ["radius"],
    },
    rectangleDimensions: {
      type: "object",
      properties: {
        width: { type: "number", minimum: 1, maximum: 1600 },
        height: { type: "number", minimum: 1, maximum: 1600 },
      },
      required: ["width", "height"],
    },
    vectorDimensions: {
      type: "object",
      properties: {
        dx: { type: "number", minimum: -1600, maximum: 1600 },
        dy: { type: "number", minimum: -1600, maximum: 1600 },
        strokeWidth: { type: "number", minimum: 1, maximum: 1600 },
      },
      required: ["dx", "dy", "strokeWidth"],
    },
    textDimensions: {
      type: "object",
      properties: {
        fontSize: { type: "number", minimum: 1, maximum: 1600 },
      },
      required: ["fontSize"],
    },
    visualObject: {
      type: "object",
      description:
        "An object ID is unique within a step. Across a lesson, reuse the same ID and type to animate an object.",
      required: ["id", "type", "position", "dimensions", "color"],
      properties: {
        id: {
          type: "string",
          minLength: 1,
          maxLength: 64,
          pattern: "^[A-Za-z][A-Za-z0-9_-]{0,63}$",
        },
        type: { enum: ["circle", "rectangle", "line", "arrow", "text"] },
        position: { $ref: "#/$defs/position" },
        dimensions: { type: "object" },
        color: { type: "string", pattern: "^#[0-9A-Fa-f]{6}$" },
        label: { type: "string", minLength: 1, maxLength: 160 },
        rotation: { type: "number", minimum: -360, maximum: 360 },
        highlight: { type: "boolean" },
      },
    },
    step: {
      type: "object",
      properties: {
        description: { type: "string", minLength: 1, maxLength: 500 },
        duration: { type: "number", minimum: 300, maximum: 30000 },
        objects: {
          type: "array",
          maxItems: 60,
          items: { $ref: "#/$defs/visualObject" },
        },
      },
      required: ["description", "duration", "objects"],
    },
  },
};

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
  assert(lesson && typeof lesson === "object", "lesson must be an object");
  assert(typeof lesson.conceptId === "string" && lesson.conceptId.trim(), "missing conceptId");
  assert(typeof lesson.title === "string" && lesson.title.trim(), "missing title");
  assert(typeof lesson.description === "string" && lesson.description.trim(), "missing description");
  assert(lesson.renderer === "svg", 'renderer must be "svg"');
  assert(
    Array.isArray(lesson.steps) && lesson.steps.length >= 1 && lesson.steps.length <= 30,
    "steps must have 1..30 items"
  );

  const seenTypeById = new Map();
  const idRegex = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
  const hexRegex = /^#[0-9A-Fa-f]{6}$/;

  for (const step of lesson.steps) {
    assert(typeof step.description === "string" && step.description.trim(), "step missing description");
    assert(
      typeof step.duration === "number" && step.duration >= 300 && step.duration <= 30000,
      "step duration out of range (300..30000)"
    );
    assert(Array.isArray(step.objects) && step.objects.length <= 60, "step objects exceeds 60");

    const stepIds = new Set();
    for (const obj of step.objects) {
      assert(typeof obj.id === "string" && idRegex.test(obj.id), `invalid object id: ${obj.id}`);
      assert(!stepIds.has(obj.id), `duplicate object id in step: ${obj.id}`);
      stepIds.add(obj.id);

      const prevType = seenTypeById.get(obj.id);
      if (prevType) {
        assert(prevType === obj.type, `object ${obj.id} changed type from ${prevType} to ${obj.type}`);
      } else {
        seenTypeById.set(obj.id, obj.type);
      }

      assert(
        ["circle", "rectangle", "line", "arrow", "text"].includes(obj.type),
        `invalid object type: ${obj.type}`
      );
      assert(
        obj.position && typeof obj.position.x === "number" && typeof obj.position.y === "number",
        `object ${obj.id} missing position`
      );
      assert(obj.dimensions && typeof obj.dimensions === "object", `object ${obj.id} missing dimensions`);
      assert(typeof obj.color === "string" && hexRegex.test(obj.color), `invalid color on ${obj.id}`);

      if (obj.type === "circle") {
        assert(typeof obj.dimensions.radius === "number", `circle ${obj.id} needs radius`);
      } else if (obj.type === "rectangle") {
        assert(
          typeof obj.dimensions.width === "number" && typeof obj.dimensions.height === "number",
          `rectangle ${obj.id} needs width & height`
        );
      } else if (obj.type === "line" || obj.type === "arrow") {
        assert(
          typeof obj.dimensions.dx === "number" &&
            typeof obj.dimensions.dy === "number" &&
            typeof obj.dimensions.strokeWidth === "number",
          `${obj.type} ${obj.id} needs dx, dy, and strokeWidth`
        );
      } else if (obj.type === "text") {
        assert(typeof obj.dimensions.fontSize === "number", `text ${obj.id} needs fontSize`);
        assert(typeof obj.label === "string" && obj.label.length >= 1, `text ${obj.id} needs label`);
      }
    }
  }

  return lesson;
}

/**
 * Single function for Lynn's Knowledge Forest SVG animation lesson contract.
 * @param {{ question: string, conceptId?: string, context?: string }} input
 */
export async function generateAnimationLesson({ question, conceptId = "", context = "" }) {
  assert(typeof question === "string" && question.trim().length > 0, "question is required");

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
${JSON.stringify(KNOWLEDGE_FOREST_SCHEMA)}

Example Output:
${JSON.stringify(EXAMPLE_ANIMATION_LESSON)}
`;

  const out = await callGeminiJson([textPart(prompt)], { temperature: 0.3 });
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