# Knowledge Forest

An educational web application built during HerHacks. Upload PDF study materials, play a diagnostic battle quiz, explore AI-generated animations, and track learning progress in a knowledge forest.

## Run locally

Requires Node.js 24 and npm.

```bash
npm ci
npm run dev
```

Open http://localhost:3000/ for Home, or http://localhost:3000/battle.html for Battle. For live AI generation, copy .env.example to .env and configure your own GEMINI_API_KEY. The bundled animation lessons and sample quiz can be explored without an API key. Battle answers are stored after each response in browser localStorage; Animation uses the most recent answered battle and My Forest reflects concept accuracy and lesson completion. Mastery means at least 80% accuracy; watching an animation records review, not mastery. Progress is browser-local and not synced to an account. Do not commit credentials.

- `npm run build:frontend` generates the static frontend in `dist/`.
- `npm start` starts the Express API and serves `dist/` if built.
- `npm test` runs mocked API and regression tests (no Gemini key required).

The standalone static frontend retains the original Render API endpoint; local development on port 3000 uses the local API. Legacy project URLs redirect to the reorganized pages.

## Repository organization

```text
frontend/
  index.html           Home / main navigation
  home.html            Home (compatible URL)
  battle.html          Battle Challenge
  games/               Game logic, assets, game styles
  animations/          Animation player, renderer, lesson data and schema
  forest/              Forest UI, progress and local storage
  shared/              Common theme, navigation and API configuration
  project/             Compatibility redirects only
backend/
  server.js            Express API
  gemini.js            AI generation and validation
  grader.js            Quiz grading
tests/                 Automated tests
server.js              Compatibility entry for existing deployments
build-frontend.mjs     Static frontend build
```

The production implementation uses native HTML, CSS, and JavaScript modules. The earlier React/mock scaffold was not wired into the working HTML entry and is preserved in the original Git history. The frontend and server now use the same animation JSON schema.

## Team

Original HerHacks team: Yuyang (API), Lynn (animations), Nuoyi (games), Yuki (UI and forest). The original version and its contribution history are preserved in the archive/v1.0-hackathon branch and Git history. The v2 refactor keeps the existing game, animation renderer, API contracts and forest storage.

## API

`GET /api/health`, `POST /api/extract`, `POST /api/quiz`, `POST /api/answer`, `POST /api/analyze`, `POST /api/animation`. The animation player validates generated SVG lesson steps against frontend/animations/visualSchema.json. Mock lessons and test fixtures remain in the animation feature directory.

See [animation player documentation](docs/animation.md) for the lesson format and integration examples.

### Deploy the new version to Render (without replacing v1)

Connect this repository to a **new Web Service** in Render, choose the `v2-refactor` branch, and leave Root Directory blank. Use Node, `npm ci && npm run build:frontend` as the build command, `npm start` as the start command and `/api/health` as the health check path. The included `render.yaml` is intended to adopt the existing free v2 service and reference the original Her-Hack service’s Gemini configuration within the same workspace. It does not manage the original service. If deploying to another workspace, replace the references with `sync: false` and set your own Gemini API key securely in the Dashboard (never commit it). The sample quiz works without a key. The Render service serves both frontend and API on the same origin.
