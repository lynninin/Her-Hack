
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3000";
const PDF_PATH = fileURLToPath(new URL("./sample.pdf", import.meta.url));

let passed = 0;
let failed = 0;

let quizId;
let questions;
let concepts;

async function request(endpoint, method = "GET", body = null) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method,
        headers: {
            "Content-Type": "application/json",
        },
        ...(body !== null ? { body: JSON.stringify(body) } : {}),
    });

    const text = await response.text();

    let data;
    try {
        data = text ? JSON.parse(text) : {};
    } catch {
        throw new Error(`${endpoint} returned invalid JSON: ${text.slice(0, 200)}`);
    }

    return {
        status: response.status,
        ok: response.ok,
        data,
    };
}

async function runTest(name, callback) {
    try {
        await callback();
        passed++;
        console.log(`PASS: ${name}`);
    } catch (error) {
        failed++;
        console.error(`FAIL: ${name}`);
        console.error(`  ${error.message}`);
    }
}

function summary() {
    console.log("\n------------------------------");
    console.log("API TEST SUMMARY");
    console.log("------------------------------");
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Total:  ${passed + failed}`);
    console.log("------------------------------\n");

    if (failed > 0) {
        process.exitCode = 1;
    }
}

async function main() {
    console.log("\nStarting API integration tests...");
    console.log(`Server: ${API_BASE_URL}`);
    console.log(`PDF: ${PDF_PATH}\n`);

    // 1. Verify that the server is reachable.

    try {
        const health = await request("/api/health");

        assert.equal(health.status, 200);
        assert.equal(health.data.ok, true);

        console.log("PASS: Server health check");
        passed++;

        console.log("  Gemini API key configured:", health.data.hasApiKey);
        console.log("  Model:", health.data.model);
    } catch (error) {
        failed++;
        console.error("FAIL: Server health check");
        console.error(`  ${error.message}`);
        console.error("\nIs your Express server running? Try: npm start");
        summary();
        return;
    }

    // 2. Read sample.pdf.

    let pdfBase64;

    await runTest("Read sample.pdf", async () => {
        const pdfBuffer = await readFile(PDF_PATH);

        assert.ok(pdfBuffer.length > 0, "PDF is empty");

        // Basic PDF signature check.
        assert.equal(
            pdfBuffer.subarray(0, 5).toString(),
            "%PDF-",
            "File does not appear to be a PDF"
        );

        pdfBase64 = pdfBuffer.toString("base64");

        console.log("  PDF size:", pdfBuffer.length, "bytes");
    });

    if (!pdfBase64) {
        summary();
        return;
    }

    // 3. Extract concepts from the actual PDF.

    await runTest("POST /api/extract extracts PDF information", async () => {
        const result = await request("/api/extract", "POST", {
            pdfBase64,
            maxConcepts: 12,
        });

        assert.equal(result.status, 200);
        assert.ok(Array.isArray(result.data.concepts));
        assert.ok(result.data.concepts.length > 0);

        concepts = result.data.concepts;

        for (const concept of concepts) {
            assert.ok(concept.id, "Concept is missing id");
            assert.ok(concept.title, "Concept is missing title");
            assert.ok(concept.summary, "Concept is missing summary");
        }

        console.log("  Extracted subject:", result.data.subject);
        console.log("  Extracted concepts:", concepts.length);
    });

    if (!concepts?.length) {
        console.log("\nCannot continue without extracted concepts.");
        summary();
        return;
    }

    // 4. Generate a quiz from the extracted concepts.

    await runTest("POST /api/quiz generates a quiz", async () => {
        const result = await request("/api/quiz", "POST", {
            concepts,
            questionsPerConcept: 1,
        });

        assert.equal(result.status, 200);
        assert.ok(result.data.quizId);
        assert.ok(Array.isArray(result.data.questions));
        assert.ok(result.data.questions.length > 0);

        quizId = result.data.quizId;
        questions = result.data.questions;

        for (const question of questions) {
            assert.ok(question.id);
            assert.ok(question.conceptId);
            assert.ok(question.prompt);
            assert.ok(Array.isArray(question.options));

            assert.ok(Number.isInteger(question.correctIndex));
            assert.ok(
                question.correctIndex >= 0 &&
                question.correctIndex < question.options.length
            );
        }

        console.log("  Quiz ID:", quizId);
        console.log("  Questions generated:", questions.length);
    });

    if (!questions?.length) {
        console.log("\nCannot continue without generated questions.");
        summary();
        return;
    }

    // 5. Grade a correct answer.

    const firstQuestion = questions[0];

    await runTest("POST /api/answer grades a correct answer", async () => {
        const result = await request("/api/answer", "POST", {
            quizId,
            questionId: firstQuestion.id,
            answerIndex: firstQuestion.correctIndex,
            attemptId: randomUUID(),
        });

        assert.equal(result.status, 200);
        assert.equal(result.data.questionId, firstQuestion.id);
        assert.equal(result.data.isCorrect, true);

        assert.ok("correctAnswer" in result.data);
        assert.ok("chosenAnswer" in result.data);
        assert.ok("explanation" in result.data);
    });

    // 6. Grade an incorrect answer.

    const wrongQuestion = questions.find(
        question => question.options.length > 1
    );

    if (wrongQuestion) {
        await runTest("POST /api/answer grades an incorrect answer", async () => {
            const wrongIndex =
                (wrongQuestion.correctIndex + 1) %
                wrongQuestion.options.length;

            const result = await request("/api/answer", "POST", {
                quizId,
                questionId: wrongQuestion.id,
                answerIndex: wrongIndex,
                attemptId: randomUUID(),
            });

            assert.equal(result.status, 200);
            assert.equal(result.data.isCorrect, false);
        });
    }

    // 7. Reject an unknown question.

    await runTest("POST /api/answer rejects unknown question", async () => {
        const result = await request("/api/answer", "POST", {
            quizId,
            questionId: "unknown_question",
            answerIndex: 0,
            attemptId: randomUUID(),
        });

        assert.equal(result.ok, false);
        assert.ok(result.status >= 400);
    });

    // 8. Reject an invalid answer index.

    await runTest("POST /api/answer rejects invalid answer index", async () => {
        const result = await request("/api/answer", "POST", {
            quizId,
            questionId: firstQuestion.id,
            answerIndex: 999,
            attemptId: randomUUID(),
        });

        assert.equal(result.ok, false);
        assert.ok(result.status >= 400);
    });

    // 9. Analyze the quiz answers.

    await runTest("POST /api/analyze analyzes quiz answers", async () => {
        const answers = {};

        for (const question of questions) {
            answers[question.id] = question.correctIndex;
        }

        // Deliberately make one answer incorrect if possible.
        if (wrongQuestion) {
            answers[wrongQuestion.id] =
                (wrongQuestion.correctIndex + 1) %
                wrongQuestion.options.length;
        }

        const result = await request("/api/analyze", "POST", {
            quizId,
            concepts,
            quiz: { questions },
            answers,
        });

        assert.equal(result.status, 200);

        assert.ok(result.data.accuracy);
        assert.ok(typeof result.data.accuracy.correctCount === "number");
        assert.ok(typeof result.data.accuracy.totalQuestions === "number");
        assert.ok(typeof result.data.accuracy.accuracyPercent === "number");

        assert.ok(Array.isArray(result.data.results));
        assert.ok(Array.isArray(result.data.mistakes));
        assert.ok(result.data.diagnosis);
    });

    // 10. Reject missing answers.

    await runTest("POST /api/analyze rejects missing answers", async () => {
        const result = await request("/api/analyze", "POST", {
            quizId,
            concepts,
            quiz: { questions },
        });

        assert.equal(result.ok, false);
        assert.ok(result.status >= 400);
    });

    summary();
}

main().catch(error => {
    console.error("\nUnexpected test error:", error);
    process.exitCode = 1;
});
