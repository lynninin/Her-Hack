import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import test from "node:test";
import { app } from "../backend/server.js";

const schema = JSON.parse(readFileSync(new URL("../frontend/animations/visualSchema.json", import.meta.url), "utf8"));
const position = { x: 220, y: 140 };
const object = (id, type, dimensions, extra = {}) => ({
  id, type, position, dimensions, color: "#304d35", ...extra,
});
const circle = object("point", "circle", { radius: 12 }, { rotation: -360, highlight: true });
const box = object("middle", "rectangle", { width: 85, height: 45 });
const arrow = object("flow", "arrow", { dx: 1600, dy: -1600, strokeWidth: 2 });
const line = object("axis", "line", { dx: 120, dy: 0, strokeWidth: 2 });
const label = object("label", "text", { fontSize: 18 }, { label: "Compare the middle element" });

function lesson(conceptId, title, objects) {
  return {
    conceptId,
    title,
    description: "A mocked SVG lesson used to check the animation contract.",
    renderer: "svg",
    steps: [
      { description: "Start the visual.", duration: 500, objects },
      {
        description: "Move to the next state.",
        duration: 500,
        objects: objects.map((entry) => ({ ...entry, position: { x: 350, y: 200 } })),
      },
    ],
  };
}

const subjects = [
  lesson("matrix-transformation", "Matrix transformation", [circle, line]),
  lesson("blood-circulation", "Blood circulation", [arrow, circle]),
  lesson("binary-search", "Binary search", [box, label]),
];

test("POST /api/animation with mocked Gemini", async (suite) => {
  const originalFetch = globalThis.fetch;
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  process.env.GEMINI_API_KEY = "mock-only-key";
  process.env.GEMINI_MODEL = "gemini-2.5-flash";
  const requests = [];
  let upstream;
  suite.mock.method(globalThis, "fetch", (url, options) => {
    assert.equal(new URL(url).origin, "https://generativelanguage.googleapis.com");
    requests.push({ url, ...options });
    return upstream(options);
  });
  const server = app.listen(0, "127.0.0.1");
  suite.after(async () => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });
  await once(server, "listening");

  const endpoint = "http://127.0.0.1:" + server.address().port + "/api/animation";

  async function postRaw(body) {
    const response = await originalFetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
    assert.match(response.headers.get("content-type"), /^application\/json/);
    return { status: response.status, body: await response.json() };
  }

  const post = (payload) => postRaw(JSON.stringify(payload));
  const sendText = (text) => {
    upstream = () => Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  };
  const sendLesson = (value) => sendText(JSON.stringify(value));

  function captureLogs(subtest) {
    const records = [];
    for (const level of ["warn", "error"]) {
      subtest.mock.method(console, level, (...args) => records.push(args.join(" ")));
    }
    return records;
  }

  for (const sample of subjects) {
    await suite.test("renders a valid " + sample.title + " lesson", async () => {
      sendLesson(sample);
      const response = await post({ question: "Explain " + sample.title, context: "Introductory lesson." });
      assert.deepEqual(response, { status: 200, body: sample });
      const prompt = JSON.parse(requests.at(-1).body).contents[0].parts[0].text;
      const [schemaInPrompt] = prompt.split("JSON Schema:\n")[1].split("\n\nExample Output:");
      assert.deepEqual(JSON.parse(schemaInPrompt), schema);
    });
  }

  await suite.test("omits blank optional shape labels without retrying generation", async () => {
    const sample = structuredClone(subjects[0]);
    sample.steps[0].objects[0].label = "";
    sample.steps[1].objects[0].label = "  ";
    const start = requests.length;
    sendLesson(sample);
    assert.deepEqual(await post({ question: "Explain the topic." }), { status: 200, body: subjects[0] });
    assert.equal(requests.length - start, 1);
  });

  await suite.test("uses the exact requested concept ID when Gemini changes or omits it", async () => {
    for (const result of [{ ...subjects[0], conceptId: "different" }, { ...subjects[0], conceptId: undefined }]) {
      sendLesson(result);
      const requested = "topic-🔬";
      const response = await post({ question: "Explain the topic.", conceptId: requested });
      assert.deepEqual(response, { status: 200, body: { ...subjects[0], conceptId: requested } });
    }
  });

  const invalidLessons = [
    ["missing concept ID", 0, (value) => delete value.conceptId],
    ["title length", 0, (value) => { value.title = "A".repeat(101); }],
    ["x position limit", 0, (value) => { value.steps[0].objects[0].position.x = 1601; }],
    ["y position limit", 1, (value) => { value.steps[0].objects[0].position.y = -451; }],
    ["circle radius", 0, (value) => { value.steps[0].objects[0].dimensions.radius = 0; }],
    ["missing rectangle height", 2, (value) => { delete value.steps[0].objects[0].dimensions.height; }],
    ["vector length", 1, (value) => { value.steps[0].objects[0].dimensions.dx = 1601; }],
    ["stroke width", 1, (value) => { value.steps[0].objects[0].dimensions.strokeWidth = 0; }],
    ["text font size", 2, (value) => { value.steps[0].objects[1].dimensions.fontSize = 0; }],
    ["missing text label", 2, (value) => { delete value.steps[0].objects[1].label; }],
    ["empty text label", 2, (value) => { value.steps[0].objects[1].label = ""; }],
    ["rotation limit", 0, (value) => { value.steps[0].objects[0].rotation = 361; }],
    ["highlight type", 1, (value) => { value.steps[0].objects[0].highlight = "true"; }],
    ["invalid ID characters", 2, (value) => { value.steps[0].objects[0].id = "1 invalid"; }],
    ["duplicate ID", 2, (value) => { value.steps[0].objects.push(value.steps[0].objects[0]); }, true],
    ["changed type for a reused ID", 0, (value) => {
      value.steps[1].objects[0] = { ...box, id: value.steps[0].objects[0].id };
    }, true],
  ];
  for (const [name, index, change, inconsistentId] of invalidLessons) {
    await suite.test("rejects " + name + " from Gemini", async () => {
      const sample = structuredClone(subjects[index]);
      change(sample);
      sendLesson(sample);
      const count = requests.length;
      assert.deepEqual(await post({ question: "Explain the topic." }), {
        status: 502,
        body: { error: inconsistentId
          ? "Gemini returned a lesson with inconsistent object IDs."
          : "Gemini returned a lesson that does not match the animation schema." },
      });
      assert.equal(requests.length, count + 1);
    });
  }

  await suite.test("rejects malformed request JSON and invalid fields before calling Gemini", async () => {
    const count = requests.length;
    assert.deepEqual(await postRaw('{"question":'), {
      status: 400, body: { error: "Invalid JSON request body." },
    });
    assert.deepEqual(await post({ question: " " }), {
      status: 400, body: { error: "question string is required." },
    });
    for (const conceptId of [true, "😺".repeat(81), "  "]) {
      const response = await post({ question: "Explain the topic.", conceptId });
      assert.equal(response.status, 400);
      assert.match(response.body.error, /^conceptId/);
    }
    assert.deepEqual(await post({ question: "Explain the topic.", context: {} }), {
      status: 400, body: { error: "context must be a string when supplied." },
    });
    assert.equal(requests.length, count);
  });

  await suite.test("returns safe errors for unavailable, malformed, and timed-out generation", async (subtest) => {
    delete process.env.GEMINI_API_KEY;
    const count = requests.length;
    assert.deepEqual(await post({ question: "Explain the topic." }), {
      status: 503, body: { error: "Animation generation is not configured." },
    });
    assert.equal(requests.length, count);
    process.env.GEMINI_API_KEY = "mock-only-key";

    upstream = () => new Response("Private provider diagnostic.", { status: 500 });
    assert.deepEqual(await post({ question: "Explain the topic." }), {
      status: 502, body: { error: "The animation provider could not generate a lesson." },
    });
    assert.equal(requests.length, count + 1);

    sendText('{"steps":');
    assert.deepEqual(await post({ question: "Explain the topic." }), {
      status: 502, body: { error: "Gemini returned invalid animation JSON." },
    });

    const nativeTimeout = AbortSignal.timeout.bind(AbortSignal);
    let timeoutMs;
    subtest.mock.method(AbortSignal, "timeout", (ms) => {
      if (ms !== 45_000) return nativeTimeout(ms);
      timeoutMs = ms;
      return nativeTimeout(15);
    });
    upstream = ({ signal }) => new Promise((_resolve, reject) => {
      if (signal.aborted) reject(signal.reason);
      else signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
    assert.deepEqual(await post({ question: "Explain the topic." }), {
      status: 504, body: { error: "Animation generation timed out. Try again." },
    });
    assert.equal(timeoutMs, 45_000);
    assert.equal(requests.length, count + 3);
  });

  await suite.test("falls back once when Gemini returns 404 for the deprecated Flash model", async (subtest) => {
    const records = captureLogs(subtest);
    const count = requests.length;
    upstream = () => requests.length === count + 1
      ? Response.json({
        error: {
          code: 404, status: "NOT_FOUND", message: "DO-NOT-LOG provider message",
          details: [{ reason: "MODEL_NOT_FOUND", metadata: { apiKey: "mock-only-key" } }],
        },
      }, { status: 404 })
      : Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(subjects[0]) }] } }] });

    assert.deepEqual(await post({ question: "Explain the topic." }), { status: 200, body: subjects[0] });
    const attempts = requests.slice(count);
    assert.deepEqual(attempts.map((request) => new URL(request.url).pathname), [
      "/v1beta/models/gemini-2.5-flash:generateContent",
      "/v1beta/models/gemini-3.5-flash-lite:generateContent",
    ]);
    assert.equal(attempts[0].signal, attempts[1].signal);
    for (const attempt of attempts) {
      assert.equal(attempt.headers["x-goog-api-key"], "mock-only-key");
      assert.deepEqual(JSON.parse(attempt.body).generationConfig, { responseMimeType: "application/json" });
    }
    assert.equal(records.length, 1);
    assert.match(records[0], /"stage":"legacy_model_fallback"/);
    assert.match(records[0], /"upstreamStatus":404/);
    assert.match(records[0], /"upstreamError":"NOT_FOUND"/);
    assert.doesNotMatch(records[0], /DO-NOT-LOG|mock-only-key/);
  });

  await suite.test("logs safe upstream status, code, and known reason without retrying authentication or quota failures", async (subtest) => {
    const records = captureLogs(subtest);
    const count = requests.length;
    upstream = () => Response.json({
      error: {
        code: 403, status: "PERMISSION_DENIED", message: "DO-NOT-LOG private response",
        details: [{ reason: "API_KEY_SERVICE_BLOCKED", metadata: { secret: "mock-only-key" } }],
      },
    }, { status: 403 });
    assert.deepEqual(await post({ question: "DO-NOT-LOG user question" }), {
      status: 502, body: { error: "The animation provider could not generate a lesson." },
    });
    upstream = () => Response.json({
      error: { code: 429, status: "RESOURCE_EXHAUSTED", details: [{ reason: "QUOTA_EXCEEDED" }] },
    }, { status: 429 });
    assert.deepEqual(await post({ question: "Explain the topic." }), {
      status: 429, body: { error: "The animation provider rate limit was reached. Try again later." },
    });
    assert.equal(requests.length, count + 2);
    assert.match(records[0], /"upstreamStatus":403.*"upstreamCode":403.*"upstreamError":"PERMISSION_DENIED".*"upstreamReason":"API_KEY_SERVICE_BLOCKED"/);
    assert.match(records[1], /"upstreamStatus":429.*"upstreamError":"RESOURCE_EXHAUSTED".*"upstreamReason":"QUOTA_EXCEEDED"/);
    assert.doesNotMatch(records.join("\n"), /DO-NOT-LOG|mock-only-key/);
  });

  await suite.test("ignores thought parts and keeps code fences inside lesson strings", async () => {
    const lessonWithFences = { ...subjects[2], description: "Show ```some code``` as text." };
    upstream = () => Response.json({
      candidates: [{
        finishReason: "STOP",
        content: { parts: [
          { thought: true, text: "Not part of the answer." },
          { text: "```json\n" + JSON.stringify(lessonWithFences) + "\n```" },
        ] },
      }],
    });
    assert.deepEqual(await post({ question: "Explain the topic." }), { status: 200, body: lessonWithFences });
  });

  await suite.test("distinguishes blocked responses, truncated JSON, and schema errors without logging model output", async (subtest) => {
    const records = captureLogs(subtest);
    upstream = () => Response.json({
      promptFeedback: { blockReason: "SAFETY", blockReasonMessage: "DO-NOT-LOG" },
    });
    assert.equal((await post({ question: "Explain the topic." })).status, 502);
    upstream = () => Response.json({
      candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: '{"title":"DO-NOT-LOG' }] } }],
    });
    assert.equal((await post({ question: "Explain the topic." })).status, 502);
    sendLesson({ ...subjects[0], title: "DO-NOT-LOG".repeat(12) });
    assert.equal((await post({ question: "Explain the topic." })).status, 502);
    assert.match(records[0], /"stage":"upstream_candidate".*"upstreamStatus":200.*"blockReason":"SAFETY"/);
    assert.match(records[1], /"stage":"lesson_json".*"upstreamStatus":200.*"finishReason":"MAX_TOKENS"/);
    assert.match(records[2], /"stage":"lesson_schema".*"path":"\/title".*"keyword":"maxLength"/);
    assert.doesNotMatch(records.join("\n"), /DO-NOT-LOG|mock-only-key/);
  });
});
