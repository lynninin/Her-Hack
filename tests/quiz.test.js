import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { app } from "../backend/server.js";
import QuestionManager from "../frontend/games/questionManage.js";
import ScoreManager from "../frontend/games/scoreManage.js";

const concepts = [
  { id: "motion-1", title: "Motion", summary: "Velocity measures change in position." },
  { id: "force-2", title: "Force", summary: "Net force determines acceleration." },
];

function question(conceptId, prompt) {
  return {
    conceptId, prompt, options: ["Correct answer", "Wrong answer", "Option C", "Option D"],
    correctIndex: 0, optionMisconceptions: [null, "Confuses force with velocity.", null, null],
    explanation: "Compare the quantities in the concept summary.",
  };
}

test("Quiz, frontend answers, and analysis with mocked Gemini", async (suite) => {
  const localFetch = globalThis.fetch;
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  process.env.GEMINI_API_KEY = "mock-only-key";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  const requests = [];
  const queuedResponses = [];
  suite.mock.method(globalThis, "fetch", (url, options) => {
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    const request = JSON.parse(options.body);
    assert.equal(request.generationConfig.responseMimeType, "application/json");
    assert.equal(Object.hasOwn(request.generationConfig, "temperature"), false);
    requests.push(request);
    assert.ok(queuedResponses.length, "Unexpected Gemini request");
    const text = JSON.stringify(queuedResponses.shift());
    return Response.json({ candidates: [{ content: { parts: [{ thought: true, text: "discard" }, { text }] } }] });
  });

  const server = app.listen(0, "127.0.0.1");
  suite.after(async () => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });
  await once(server, "listening");

  async function post(path, payload) {
    const response = await localFetch(`http://127.0.0.1:${server.address().port}/api/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return { status: response.status, body: await response.json() };
  }

  await suite.test("canonical and legacy prompt fields produce stable IDs used by both graders", async () => {
    const legacy = question(concepts[1].id, undefined);
    queuedResponses.push({ questions: [
      question(concepts[0].id, "What does velocity measure?"),
      { ...legacy, question: "What determines acceleration?" },
    ] });
    const { status, body: quiz } = await post("quiz", { concepts });
    assert.equal(status, 200);
    assert.match(quiz.quizId, /^quiz_/);
    assert.deepEqual(quiz.questions.map(q => q.id), ["q1", "q2"]);
    assert.equal(quiz.questions[1].prompt, "What determines acceleration?");
    assert.equal(Object.hasOwn(quiz.questions[1], "question"), false);

    const manager = new QuestionManager();
    const score = new ScoreManager();
    const [one, two] = manager.setQuestions(quiz.questions);
    score.recordAnswer(one, 0);
    score.recordAnswer(two, 1);
    const answer = await post("answer", { quizId: quiz.quizId, questionId: two.id, answerIndex: 1, attemptId: "mock-attempt" });
    assert.equal(answer.status, 200);
    assert.equal(answer.body.questionId, two.id);
    assert.equal(answer.body.isCorrect, false);

    const diagnosis = { summary: "Review acceleration.", diagnoses: [{ questionId: two.id, conceptId: two.conceptId }] };
    queuedResponses.push(diagnosis, diagnosis);
    const responses = await Promise.all([
      post("analyze", { quizId: quiz.quizId, answers: score.getAnswers() }),
      post("analyze", { concepts, quiz: { questions: quiz.questions }, answers: score.getAnswers() }),
    ]);
    for (const result of responses) {
      assert.equal(result.status, 200);
      assert.deepEqual(result.body.accuracy, { correctCount: 1, totalQuestions: 2, accuracyPercent: 50 });
      assert.equal(result.body.mistakes[0].questionId, two.id);
      assert.equal(result.body.mistakes[0].question, two.prompt);
      assert.deepEqual(result.body.diagnosis, diagnosis);
    }
  });

  await suite.test("structured output and prompt specify canonical fields and the requested count", async () => {
    queuedResponses.push({ questions: concepts.flatMap(({ id }) => [
      question(id, "First prompt"), question(id, "Second prompt"),
    ]) });
    const { status, body } = await post("quiz", { concepts, questionsPerConcept: 2 });
    assert.equal(status, 200);
    assert.equal(body.questions.length, 4);
    assert.equal(new Set(body.questions.map(q => q.id)).size, 4);
    const { contents, generationConfig } = requests.at(-1);
    assert.match(contents[0].parts[0].text, /exactly 2 questions per concept/);
    const item = generationConfig.responseJsonSchema.properties.questions.items;
    assert.deepEqual(item.required, ["conceptId", "prompt", "options", "correctIndex", "optionMisconceptions", "explanation"]);
    assert.equal(item.properties.options.minItems, 4);
    assert.equal(item.properties.options.maxItems, 4);
    assert.equal(item.properties.correctIndex.maximum, 3);
  });

  await suite.test("a response missing both prompt fields is retried once", async () => {
    const valid = question(concepts[0].id, "A complete prompt");
    queuedResponses.push({ questions: [{ ...valid, prompt: " " }] }, { questions: [valid] });
    const before = requests.length;
    const result = await post("quiz", { concepts: concepts.slice(0, 1) });
    assert.equal(result.status, 200);
    assert.equal(result.body.questions[0].prompt, valid.prompt);
    assert.equal(requests.length - before, 2);
  });

  for (const [name, overrides, error] of [
    ["missing prompt", { prompt: "" }, /missing prompt/],
    ["unusable options", { options: ["A", "B", "C", ""] }, /four non-empty options/],
    ["invalid answer index", { correctIndex: 4 }, /invalid correctIndex/],
    ["unknown concept", { conceptId: "unknown" }, /unknown conceptId/],
    ["wrong concept coverage", {}, /expected 1 questions per concept/],
  ]) {
    await suite.test(`persistent ${name} is rejected after two mocked attempts`, async (subtest) => {
      subtest.mock.method(console, "error", () => {});
      const bad = { questions: [{ ...question(concepts[0].id, "Mock prompt"), ...overrides }] };
      queuedResponses.push(bad, bad);
      const before = requests.length;
      const result = await post("quiz", { concepts });
      assert.equal(result.status, 500);
      assert.match(result.body.error, error);
      assert.equal(requests.length - before, 2);
    });
  }

  await suite.test("invalid requested count never reaches Gemini", async () => {
    const before = requests.length;
    assert.equal((await post("quiz", { concepts, questionsPerConcept: 0 })).status, 400);
    assert.equal(requests.length, before);
  });
});
