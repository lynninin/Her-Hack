import { API_BASE_URL } from "./api.js";

const storageKey = "knowledge-forest:study-quest";
export const questPage = "./project/animations/animation.html#study-quest";

export function saveStudyQuest(quest) {
    sessionStorage.setItem(storageKey, JSON.stringify(quest));
}

export function readStudyQuest() {
    try {
        return JSON.parse(sessionStorage.getItem(storageKey));
    } catch {
        return null;
    }
}

export async function connectStudyQuest({ loadAnimation, requestAnimation, completionEvent }) {
    const quest = readStudyQuest();
    if (!quest?.request) return;

    const retry = document.getElementById("study-quest-retry");
    const practice = document.getElementById("study-quest-practice");
    const svg = document.getElementById("lesson-svg");
    let generatedLesson;

    svg.addEventListener(completionEvent, ({ detail }) => {
        if (generatedLesson && detail.conceptId === generatedLesson.conceptId && detail.title === generatedLesson.title) {
            practice.hidden = false;
        }
    });

    async function generate() {
        retry.hidden = true;
        try {
            const response = requestAnimation(quest.request, { baseUrl: API_BASE_URL }).then(spec => {
                if (spec?.conceptId !== quest.request.conceptId) {
                    throw new Error("The animation does not match your selected concept.");
                }
                return spec;
            });
            if (await loadAnimation(response)) generatedLesson = await response;
        } catch {
            // The animation loader announces the error and keeps the current lesson.
            retry.hidden = false;
        }
    }

    retry.addEventListener("click", generate);
    await generate();
}
