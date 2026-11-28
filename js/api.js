
export const API_BASE_URL = "https://her-hack.onrender.com";

// ==================================
// GENERAL API REQUEST
// ==================================

async function apiRequest(endpoint, body = null) {
    const options = body === null
        ? {
            method: "GET"
        }
        : {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(body)
        };

    const response = await fetch(
        `${API_BASE_URL}${endpoint}`,
        options
    );

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("Backend returned an invalid response.");
    }

    if (!response.ok) {
        throw new Error(
            data.error || `API request failed: ${response.status}`
        );
    }

    return data;
}


// ==================================
// 1. CHECK BACKEND
// GET /api/health
// ==================================

export async function checkBackend() {
    return apiRequest("/api/health");
}


// ==================================
// 2. CONVERT PDF TO BASE64
// ==================================

export function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
            const result = reader.result;

            if (typeof result !== "string") {
                reject(new Error("Failed to read PDF."));
                return;
            }

            resolve(result.split(",")[1]);
        };

        reader.onerror = () => {
            reject(new Error("Failed to read PDF."));
        };

        reader.readAsDataURL(file);
    });
}


// ==================================
// 3. EXTRACT PDF INFORMATION
// POST /api/extract
// ==================================

export async function extractPdfInfo(pdfBase64) {
    if (!pdfBase64) {
        throw new Error("PDF data is required.");
    }

    return apiRequest("/api/extract", {
        pdfBase64,
        maxConcepts: 12
    });
}


// ==================================
// 4. GENERATE QUIZ
// POST /api/quiz
// ==================================

export async function generateDiagnosisQuiz(concepts) {
    if (!Array.isArray(concepts) || concepts.length === 0) {
        throw new Error("Concepts are required to generate a quiz.");
    }

    const data = await apiRequest("/api/quiz", {
        concepts,
        questionsPerConcept: 1
    });

    return {
        quizId: data.quizId,
        questions: data.questions
    };
}


// ==================================
// 5. SUBMIT ONE ANSWER
// POST /api/answer
// ==================================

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


// ==================================
// 6. ANALYZE QUIZ RESULTS
// POST /api/analyze
// ==================================

export async function analyzeQuizResult(
    quizId,
    concepts,
    questions,
    answers
) {
    return apiRequest("/api/analyze", {
        quizId,
        concepts,
        quiz: {
            questions
        },
        answers
    });
}


// ==================================
// 7. GENERATE ANIMATION LESSON
// POST /api/animation
// ==================================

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
