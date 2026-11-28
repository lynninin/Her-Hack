
// Timer variables

let startTime = null;
let elapsedTime = 0;
let isRunning = false;


// Start or resume timer

export function startTimer() {

    if (isRunning) {
        return;
    }

    startTime = Date.now();
    isRunning = true;
}


// Pause timer

export function pauseTimer() {

    if (!isRunning) {
        return;
    }

    elapsedTime += Date.now() - startTime;

    isRunning = false;
    startTime = null;
}


// Get current session duration

export function getElapsedTime() {

    if (isRunning) {
        return elapsedTime + (Date.now() - startTime);
    }

    return elapsedTime;
}


// End timer and save study duration

export function endTimer() {

    pauseTimer();

    const studyDuration = elapsedTime;

    saveStudyTime(studyDuration);

    elapsedTime = 0;

    return studyDuration;
}


// Generate today's storage key

function getTodayKey() {

    return "studyTime:" + new Date().toDateString();
}


// Save daily study time

function saveStudyTime(duration) {

    const key = getTodayKey();

    const previousTime =
        Number(localStorage.getItem(key)) || 0;

    const totalTime = previousTime + duration;

    localStorage.setItem(key, totalTime);
}


// Retrieve today's study minutes

export function getTodayStudyMinutes() {

    const key = getTodayKey();

    const milliseconds =
        Number(localStorage.getItem(key)) || 0;

    return Math.floor(milliseconds / 60000);
}
