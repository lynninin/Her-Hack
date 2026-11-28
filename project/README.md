# Knowledge Forest

Knowledge Forest is a HerHacks project for turning PDF course materials into a personalized study plan. Learners will take a diagnostic quiz, work through animations and games for their focus concepts, and track study time and learned concepts in a knowledge forest.

The frontend uses native HTML, CSS, and JavaScript modules. Upload, quiz, concept selection, and games retain their starter pages. Forest progress still uses localStorage.

## Preview with Live Server

Open `project/index.html` with VS Code Live Server to see the site, or open `project/animations/animation.html` directly for the standalone quest player. The animation page reads local JSON and uses a bundled font. A static HTTP server is sufficient.

The separate Express backend retains its existing mock endpoints. Backend contributors can use `npm ci` and `npm run dev` from `project/` to develop it. Put any future Gemini API key in the ignored `server/.env` file.
This starter provides navigation, shared fixtures, and mock API responses so each module can be developed independently.

## Local setup

Use Node.js 22.12+ or 24 LTS with npm.

```bash
git clone https://github.com/lynninin/Her-Hack.git
cd Her-Hack/project
npm ci
npm run dev
```

Open [the Vite frontend](http://localhost:5173). Vite forwards `/api` to Express on port 3001. Run `npm run build` to build the frontend or `npm run dev:web` to work with the frontend alone.

The frontend client uses fixtures by default. To exercise the Express routes through Vite, put `VITE_USE_MOCK_API=false` in `project/.env.local` and restart Vite. Both modes use the same response shapes. The Express routes currently return fixtures independently of request contents.

When you start the Gemini integration, copy `server/.env.example` to `server/.env` and set `GEMINI_API_KEY` locally. The backend reads that file at startup. Keep the key out of frontend variables and commits. The starter and all mock routes run without a key.

## Branches and folder ownership

| Owner | Branch | Scope |
| --- | --- | --- |
| Yuyang | `api_implementation` | `server/` and `src/services/`. PDF extraction, Gemini client and prompts, quiz generation and analysis, and visual and game specifications. |
---animation---
| Lynn | `animation` | `animations/`. Educational animations, interactive visualizations, and diagrams using SVG, Canvas, or CSS. |
| Nuoyi | `games` | `src/games/`. Arcade game, scoring, and learning assessment. |
| Yuki | `ui-forest` | `index.html`, `src/pages/`, `src/forest/`, `src/main.js`, and `src/index.css`. UI, routes, forest, and localStorage-backed progress. |
---frontend_integration---
| Lynn | `animation` | `src/animations/`. Educational animations, interactive visualizations, and diagrams using SVG, Canvas, or CSS. |
| Nuoyi | `games` | `src/games/`. STEM and humanities games, scoring, and learning assessment. |
| Yuki | `ui-forest` | `src/pages/`, `src/components/`, `src/forest/`, `src/App.jsx`, `src/main.jsx`, and `src/index.css`. UI, routes, forest, and localStorage-backed progress. |
| Everyone | `main` via pull requests | `src/shared/`, root configuration, and docs. Coordinate contract and configuration changes with affected owners. |

Run these commands from your clone to start on your assigned branch. This example uses Lynn's branch.

```bash
git fetch origin
git switch animation
git merge origin/main
```

If your Git client does not create the local branch automatically, use `git switch --track origin/animation`. Commit changes to your feature branch, push it, and open a pull request into `main`. Pull in `origin/main` again before integration if it has changed. Let the affected owners know before changing shared schemas, route paths, or another module's files.

## API contracts

The existing shared API contract remains in place. All requests below use POST. The body column describes the intended integration contract. Quiz answers use zero-based option indexes.
All requests below use POST. The body column describes the intended integration contract. Quiz answers use zero-based option indexes.

| Path | Request body | Mock response |
| --- | --- | --- |
| `/api/extract` | Multipart form with PDF field `file` | `{ concepts: Concept[] }` |
| `/api/quiz` | `{ conceptIds: string[] }` | `DiagnosticQuiz` |
| `/api/analyze` | `{ quizId, answers }`, with `answers` keyed by question ID | `QuizAnalysis` |
| `/api/visual` | `{ conceptId }` | `VisualSpec` |
| `/api/game` | `{ conceptId }` | `GameSpec` |

The frontend client in `src/services/api.js` defaults to local fixtures. For a same-origin deployment with the API, the `live-api` query flag selects the server routes. The six JSON Schemas are exported from `src/shared/schemas.js`, with matching examples in `src/shared/mockData.json`. `StudyProgress` represents total study seconds and learned concept IDs, stored locally by the forest module.

## Animation JSON format

The standalone player loads one lesson spec per JSON file. Validate a lesson against [visualSchema.json](animations/visualSchema.json), then use [linked-list insertion](animations/mockVisuals.json), [balanced forces](animations/mocks/balanced-forces.json), or [the historical timeline](animations/mocks/historical-timeline.json) as a reference. The renderer also checks that IDs are unique within each step and keep the same type across steps. This animation-specific format is separate from the existing shared `VisualSpec` contract.

| Level | Fields |
| --- | --- |
| Lesson | `conceptId` (unique string, up to 80 characters), `title` (up to 100), `description` (up to 500), `renderer: "svg"`, and `steps` (1–30 entries). |
| Step | `description` (up to 500 characters), `duration` (300–30,000 milliseconds), and `objects` (a snapshot of 0–60 objects). |
| Object | `id` (starts with a letter, up to 64 letters, digits, underscores, or hyphens), `type`, `position: { x, y }`, `dimensions`, and `color` (six-digit hex). Optional `label` (up to 160 characters), `rotation` (−360 to 360 degrees), and `highlight` (boolean). |

| Object type | Required dimensions | Position and label |
| --- | --- | --- |
| `circle` | `{ radius }` | Center. Optional label centered inside. |
| `rectangle` | `{ width, height }` | Center. Optional label centered inside. |
| `line` | `{ dx, dy, strokeWidth }` | Start point. The vector gives the endpoint relative to the start. Optional label above the midpoint. |
| `arrow` | `{ dx, dy, strokeWidth }` | Same as a line, with an arrowhead at the endpoint. |
| `text` | `{ fontSize }` | Center. `label` is required. |

Coordinates are in an 800 × 450 SVG viewBox. Positive coordinates move right and down. To allow offstage entries, x can range from −800 to 1600 and y from −450 to 900. Vector components range from −1600 to 1600. Other dimensions are positive numbers from 1 to 1600. Rotation is clockwise about the object position.

Use the same ID and type across steps to animate an object's position, geometry, rotation, color, or label. Set `highlight: true` to emphasize an object. A new ID fades in, and an ID omitted from the next snapshot fades out. Each step duration includes its transition during automatic playback.

## Animation integration

With the animation page mounted, import `loadAnimation` from [animations/animation.js](animations/animation.js). Pass a lesson object directly, or pass a promise that resolves to one so the player can show loading feedback while the request is pending. The caller owns fetching and converting the response to the animation JSON format above. For example, a module located in `animations/` can try the loader with a local fixture:

```js
import { ANIMATION_COMPLETE_EVENT, loadAnimation } from './animation.js'

document.addEventListener(ANIMATION_COMPLETE_EVENT, (event) => {
  const { conceptId, title, stepCount } = event.detail
  // Use the concept ID to route to the corresponding game.
})

const mockLesson = fetch(new URL('./test-fixtures/free-fall.json', import.meta.url))
  .then((response) => {
    if (!response.ok) throw new Error('Free-fall fixture could not be loaded.')
    return response.json()
  })
await loadAnimation(mockLesson)
```

The loader resolves to `true` when it replaces the lesson and resets playback. It rejects with an error and shows feedback while keeping the active lesson if loading or validation fails. A newer load or a lesson selection supersedes a pending request, which then resolves to `false`.

`animation:complete` bubbles from the player SVG to the document after playback finishes the final step. It fires once per run and can fire again after Replay. Selecting the final step with Next alone does not emit completion.

### Try the animation API

Open **Developer API Test** below the JSON Playground. Enter the backend base URL and a question, then select **Generate Animation**. Use `http://localhost:3000` while Yuyang’s backend is running locally, or leave the base URL empty for a deployment that serves the frontend and API from the same origin. Enter the base URL without `/api/animation`.

[animationApi.js](animations/animationApi.js) sends `POST /api/animation` with `question` and the optional `conceptId` and `context` strings. The route returns a lesson object directly. The browser sends the question and optional context to the configured server. Gemini credentials are configured on that server.

```js
import { requestAnimation } from './animationApi.js'
import { loadAnimation } from './animation.js'

await loadAnimation(requestAnimation(
  { question: 'How does binary search narrow the search range?' },
  { baseUrl: 'http://localhost:3000' },
))
```

The request adapter defaults to a 60-second timeout. `loadAnimation` validates the response before replacing the current lesson and shows request or validation errors. The bundled quests and JSON Playground are available during API testing.

The historical timeline uses dates from [NASA's Brief History](https://www.nasa.gov/history/SP-4225/brief/history.htm) and [Apollo 11 mission history](https://www.nasa.gov/mission/apollo-11/).
The frontend client is in `src/services/api.js`. The six JSON Schemas are exported from `src/shared/schemas.js`, with matching examples in `src/shared/mockData.json`. Import the fixtures directly for component work. `StudyProgress` represents total study seconds and learned concept IDs, stored locally by the forest module.
