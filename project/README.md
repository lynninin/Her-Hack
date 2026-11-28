# Knowledge Forest

Knowledge Forest is a HerHacks project for turning PDF course materials into a personalized study plan. Learners will take a diagnostic quiz, work through animations and games for their focus concepts, and track study time and learned concepts in a knowledge forest.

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
| Yuyang | `feature/ai-backend` | `server/` and `src/services/`. PDF extraction, Gemini client and prompts, quiz generation and analysis, and visual and game specifications. |
| Lynn | `feature/animation` | `src/animations/`. Educational animations, interactive visualizations, and diagrams using SVG, Canvas, or CSS. |
| Nuoyi | `feature/games` | `src/games/`. STEM and humanities games, scoring, and learning assessment. |
| Yuki | `feature/ui-forest` | `src/pages/`, `src/components/`, `src/forest/`, `src/App.jsx`, `src/main.jsx`, and `src/index.css`. UI, routes, forest, and localStorage-backed progress. |
| Everyone | `main` via pull requests | `src/shared/`, root configuration, and docs. Coordinate contract and configuration changes with affected owners. |

Run these commands from your clone to start on your assigned branch. This example uses Lynn's branch.

```bash
git fetch origin
git switch feature/animation
git merge origin/main
```

If your Git client does not create the local branch automatically, use `git switch --track origin/feature/animation`. Commit changes to your feature branch, push it, and open a pull request into `main`. Pull in `origin/main` again before integration if it has changed. Let the affected owners know before changing shared schemas, route paths, or another module's files.

## API contracts

All requests below use POST. The body column describes the intended integration contract. Quiz answers use zero-based option indexes.

| Path | Request body | Mock response |
| --- | --- | --- |
| `/api/extract` | Multipart form with PDF field `file` | `{ concepts: Concept[] }` |
| `/api/quiz` | `{ conceptIds: string[] }` | `DiagnosticQuiz` |
| `/api/analyze` | `{ quizId, answers }`, with `answers` keyed by question ID | `QuizAnalysis` |
| `/api/visual` | `{ conceptId }` | `VisualSpec` |
| `/api/game` | `{ conceptId }` | `GameSpec` |

The frontend client is in `src/services/api.js`. The six JSON Schemas are exported from `src/shared/schemas.js`, with matching examples in `src/shared/mockData.json`. Import the fixtures directly for component work. `StudyProgress` represents total study seconds and learned concept IDs, stored locally by the forest module.
