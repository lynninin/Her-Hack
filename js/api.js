export const API_BASE_URL = "https://her-hack.onrender.com";
const API_BASE_URL = "https://her-hack.onrender.com";

// General API request helper
async function apiRequest(endpoint, body = null) {
    const options = body === null
        ? { method: "GET" }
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

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || "API request failed");
    }

    return data;
}

// Check backend connection
export async function checkBackend() {
    return apiRequest("/api/health");
}

// Convert uploaded PDF file to Base64
export function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
            const result = reader.result;
            resolve(result.split(",")[1]);
        };

        reader.onerror = () => {
            reject(new Error("Failed to read PDF"));
        };

        reader.readAsDataURL(file);
    });
}

// Extract knowledge points from PDF
export async function extractPdfInfo(pdfBase64) {
    return apiRequest("/api/extract", {
        pdfBase64
    });
}

// Generate quiz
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

// Analyze quiz answers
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
