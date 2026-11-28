import { getGrowthStage } from "./progress.js";

import {
    getTodayStudyMinutes
} from "./timer.js";

//create temporary database data
const subjects = [
    {
        id: "physics",
        name: "Physics",
        concepts: [
            { id: "Kinematics", name: "Kinematics", mastered: true },
            { id: "Dynamics", name: "Dynamics", mastered: true },
            { id: "Torque", name: "Torque", mastered: false },
            { id: "SHM", name: "SHM", mastered: null },
            { id: "Waves", name: "Waves", mastered: true }
        ]
    },
    {
        id: "calculus",
        name: "Calculus",
        concepts: [
            { name: "Limits", mastered: true },
            { name: "Derivatives", mastered: true },
            { name: "Integration", mastered: false }
        ]
    },
    {
        id: "cs",
        name: "Computer Science",
        concepts: [
            { name: "Arrays", mastered: true },
            { name: "Pointers", mastered: false },
            { name: "Recursion", mastered: null }
        ]
    }
];

/*
draw pixel-art tree using SVG
getTreeSVG() output different forms of tree
*/
function getTreeSVG(mastered, x = 0, y = 0,
                    accuracy = null) {

    let stage;

    if (accuracy != null) {
        stage = getGrowthStage(accuracy);
    }
    else if (mastered === true) {
        stage = "tree";
    }
    else if (mastered === false) {
        stage = "sprout";
    }
    else {
        stage = "seed";
    }

    return `
        <image
            href="assets/trees/${stage}.png"
            x="${x - 40}"
            y="${y - 80}"
            width="80"
            height="80"
        />
    `;
}


//generate the floating island 
function createIslandSVG(subject) {

    const masteredCount = subject.concepts.filter(
        concept => concept.mastered === true
    ).length;

    // Preview displays a maximum of 3 trees
    const treeCount = Math.min(masteredCount, 3);

    let trees = "";

    for (let i = 0; i < treeCount; i++) {

        //determine the tree position
        const x = 160 + (i - (treeCount - 1) / 2) * 60;
        const y = i % 2 === 0 ? 130 : 150;

        trees += getTreeSVG(true, x, y);
    }

    // No mastered concepts yet
    if (treeCount === 0) {
        trees = getTreeSVG(null, 160, 140);
    }

    return `

        <svg viewBox="0 0 320 300">

            <!-- Rock layer -->
            <polygon
                points="25,165 160,230 295,165
                        260,220 210,245 160,290
                        110,245 60,220"
                fill="#665345"/>

            <!-- Left soil -->
            <polygon
                points="25,150 160,215
                        160,240 25,175"
                fill="#956f47"/>

            <!-- Right soil -->
            <polygon
                points="160,215 295,150
                        295,175 160,240"
                fill="#514638"/>

            <!-- Grass surface -->
            <polygon
                points="25,150 160,85
                        295,150 160,215"
                fill="#a0c76a"/>

            <!-- Grass shadow -->
            <polygon
                points="160,85 295,150
                        160,215 95,184"
                fill="#89ae54"/>

            <!-- Decorations -->
            <rect x="165" y="165"
                  width="7" height="7"
                  fill="#ead078"/>

            <rect x="195" y="177"
                  width="7" height="7"
                  fill="#ead078"/>

            <!-- Dynamic trees -->
            ${trees}

        </svg>
    `;
}

//render the entire dashboard
// define only one island component and resuse it for every subject
function renderWorld() {

    const container =
        document.getElementById("island-container");

    container.innerHTML = "";

    for (const subject of subjects) {

        const island = document.createElement("button");

        island.className = "island";

        // Generate island graphic
        island.innerHTML = createIslandSVG(subject);

        // Calculate progress
        const mastered = subject.concepts.filter(
            concept => concept.mastered === true
        ).length;

        // Create label
        const label = document.createElement("div");
        label.className = "island-label";

        const title = document.createElement("h2");
        title.textContent = subject.name;

        const progress = document.createElement("p");
        progress.textContent =
            `${mastered}/${subject.concepts.length} mastered`;

        label.append(title, progress);

        island.appendChild(label);

        // Open the subject when clicked
        island.addEventListener("click", function () {
            openSubject(subject.id);
        });

        container.appendChild(island);
    }
}

//open the individual subject page
function openSubject(subjectId) {

    const subject = subjects.find(
        item => item.id === subjectId
    );

    if (!subject) return;

    // Switch pages
    document.getElementById("world-page").hidden = true;

    document.getElementById("subject-page").hidden = false;

    // Display subject name
    document.getElementById("subject-title").textContent =
        subject.name + " Island";

    const masteredCount = subject.concepts.filter(
        concept => concept.mastered === true
    ).length;

    document.getElementById("subject-progress").textContent =
        `${masteredCount}/${subject.concepts.length} mastered`;

    // Retrieve the tree container
    const container =
        document.getElementById("tree-container");

    container.innerHTML = "";

    // Calculate how many columns are needed
    const size = Math.max(
        1,
        Math.ceil(Math.sqrt(subject.concepts.length))
    );

    container.style.gridTemplateColumns =
        `repeat(${size}, 120px)`;

    // Create each individual concept tree
    for (const concept of subject.concepts) {

        const tile = document.createElement("button");

        tile.className = "tree-tile";

        tile.innerHTML = `
    <svg viewBox="0 0 100 100">
        ${getTreeSVG(
            concept.mastered,
            50,
            80,
            concept.accuracy
        )}
    </svg>
`;

        const label = document.createElement("p");
        label.textContent = concept.name;

        tile.appendChild(label);

        tile.addEventListener("click", function () {

            let status;

            if (concept.mastered === true) {
                status = "Mastered";
            }
            else if (concept.mastered === false) {
                status = "Needs more practice";
            }
            else {
                status = "Not started";
            }

            document.getElementById(
                "concept-details"
            ).textContent =
                `${concept.name}: ${status}`;
        });

        container.appendChild(tile);
    }
}

//update dashboard to calculate learning statistics
// intialize forest UI
function updateDashboard() {

    let total = 0;
    let mastered = 0;
    let needsPractice = 0;

    for (const subject of subjects) {

        total += subject.concepts.length;

        for (const concept of subject.concepts) {

            if (concept.mastered === true) {
                mastered++;
            }

            if (concept.mastered === false) {
                needsPractice++;
            }
        }
    }

    document.getElementById("mastered-count").textContent =
        `${mastered}/${total}`;

    document.getElementById("review-count").textContent =
        `${needsPractice} concepts need more practice.`;

    // Temporary demonstration values
   document.getElementById("study-time").textContent =
    `${getTodayStudyMinutes()} min`;

    document.getElementById("streak").textContent =
       `${getLearningStreak()} days`;
}


function showWorld() {

    document.getElementById("world-page").hidden = false;

    document.getElementById("subject-page").hidden = true;
}


document.getElementById("back-button")
    .addEventListener("click", showWorld);

document.getElementById("home-button")
    .addEventListener("click", showWorld);


// Start the application
renderWorld();
updateDashboard();