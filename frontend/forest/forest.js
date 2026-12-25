import { getSubjects } from "./database.js";
import { getGrowthStage, getLearningStreak } from "./progress.js";
import { getLatestSummary } from "../shared/learning.js";

const subjects = getSubjects();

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
    const treeCount = Math.min(subject.concepts.length, 3);

    let trees = "";

    for (let i = 0; i < treeCount; i++) {

        //determine the tree position
        const x = 160 + (i - (treeCount - 1) / 2) * 60;
        const y = i % 2 === 0 ? 170 : 190;

        const concept = subject.concepts[i];
        trees += getTreeSVG(concept.mastered, x, y, concept.accuracy);
    }

    // No mastered concepts yet
    if (treeCount === 0) {
        trees = getTreeSVG(null, 160, 180);
    }

    return `
        <svg viewBox="0 0 320 300" aria-hidden="true">
          <image href="assets/terrain/island.png" x="0" y="35" width="320" height="320"/>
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

    if (!subjects.length) {
        const empty = document.createElement("div");
        const tree = document.createElement("img");
        tree.src = "assets/trees/seed.png";
        tree.alt = "";
        const title = document.createElement("h2");
        title.textContent = "Plant your first seed";
        const description = document.createElement("p");
        description.textContent = "Answer questions in Battle to start growing your forest.";
        const link = document.createElement("a");
        link.className = "kf-action"; link.href = "../battle.html"; link.textContent = "Start a battle";
        empty.append(tree, title, description, link);
        empty.className = "kf-empty-forest";
        container.append(empty);
    }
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
        `repeat(${Math.min(size, 5)}, minmax(0, 1fr))`;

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
                `${concept.name}: ${status}${concept.accuracy != null ? " · " + Math.round(concept.accuracy * 100) + "% correct" : ""}${concept.animationReviewed ? " · Animation reviewed ✓" : ""}`;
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

    const result = getLatestSummary();
    document.getElementById("study-time").textContent = result ? result.answered : 0;
    document.getElementById("streak").textContent = subjects.flatMap(s => s.concepts).filter(c => c.animationReviewed).length;
}


function showWorld() {

    document.getElementById("world-page").hidden = false;

    document.getElementById("subject-page").hidden = true;
}


document.getElementById("back-button")
    .addEventListener("click", showWorld);

document.getElementById("home-button")
    .addEventListener("click", showWorld);



document.getElementById("study-button").addEventListener("click", () => {
    location.assign("../battle.html");
});

document.getElementById("upload-button").addEventListener("click", () => location.assign("../battle.html#upload"));
document.getElementById("review-button").addEventListener("click", () => location.assign("../animations/animation.html"));
renderWorld();
updateDashboard();
