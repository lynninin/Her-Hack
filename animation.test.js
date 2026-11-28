import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import test from "node:test";
import { app } from "./server.js";

const schema = JSON.parse(readFileSync(new URL("./visualSchema.json", import.meta.url), "utf8"));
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
  process.env.GEMINI_API_KEY = "mock-only-key";
  const requests = [];
  let upstream;
  suite.mock.method(globalThis, "fetch", (url, options) => {
    assert.equal(new URL(url).origin, "https://generativelanguage.googleapis.com");
    requests.push(options);
    return upstream(options);
  });
  const server = app.listen(0, "127.0.0.1");
  suite.after(async () => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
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
});
