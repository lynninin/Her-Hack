
import { API_BASE_URL } from "../shared/config.js";
export { API_BASE_URL };

async function apiRequest(endpoint, body = null) {
    const options = body === null
        ? { method: "GET" }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        };

    const response = await fetch(`${API_BASE_URL}${endpoint}`, options);

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("Invalid backend response.");
    }

    if (!response.ok) {
        throw new Error(data.error || "API request failed.");
    }

    return data;
}

export async function checkBackend() {
    return apiRequest("/api/health");
}

export function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
            if (typeof reader.result !== "string") {
                reject(new Error("Failed to read PDF."));
                return;
            }

            resolve(reader.result.split(",")[1]);
        };

        reader.onerror = () => reject(new Error("Failed to read PDF."));

        reader.readAsDataURL(file);
    });
}

export async function extractPdfInfo(pdfBase64) {
    return apiRequest("/api/extract", {
        pdfBase64,
        maxConcepts: 12
    });
}

export async function generateDiagnosisQuiz(concepts) {
    const data = await apiRequest("/api/quiz", {
        concepts,
        questionsPerConcept: 1
    });

    return {
        quizId: data.quizId,
        questions: data.questions
    };
}

export async function submitAnswer(
    quizId,
    questionId,
    answerIndex,
    attemptId
) {
    return apiRequest("/api/answer", {
        quizId,
        questionId,
        answerIndex,
        attemptId
    });
}

export async function analyzeQuizResult(
    quizId,
    concepts,
    questions,
    answers
) {
    return apiRequest("/api/analyze", {
        quizId,
        concepts,
        quiz: { questions },
        answers
    });
}

export async function generateAnimationLesson(
    question,
    conceptId = "",
    context = ""
) {
    return apiRequest("/api/animation", {
        question,
        conceptId,
        context
    });
}
