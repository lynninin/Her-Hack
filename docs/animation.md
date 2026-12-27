# Animation player

## Animation JSON format

The standalone player loads one lesson spec per JSON file. Validate a lesson against [visualSchema.json](../frontend/animations/visualSchema.json), then use [linked-list insertion](../frontend/animations/mockVisuals.json), [balanced forces](../frontend/animations/mocks/balanced-forces.json), or [the historical timeline](../frontend/animations/mocks/historical-timeline.json) as a reference. The renderer also checks that IDs are unique within each step and keep the same type across steps. This animation-specific format is separate from the existing shared `VisualSpec` contract.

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

With the animation page mounted, import `loadAnimation` from [animations/animation.js](../frontend/animations/animation.js). Pass a lesson object directly, or pass a promise that resolves to one so the player can show loading feedback while the request is pending. The caller owns fetching and converting the response to the animation JSON format above. For example, a module located in `animations/` can try the loader with a local fixture:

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

Open **Developer API Test** below the JSON Playground at `/animations/animation.html`. Enter the backend base URL and a question, then select **Generate Animation**. Use `http://localhost:3000` while Yuyang’s backend is running locally, or leave the base URL empty for the configured backend (local server during local development or the existing Render deployment). Enter the base URL without `/api/animation`.

[animationApi.js](../frontend/animations/animationApi.js) sends `POST /api/animation` with `question` and the optional `conceptId` and `context` strings. The route returns a lesson object directly. The browser sends the question and optional context to the configured server. Gemini credentials are configured on that server.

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
