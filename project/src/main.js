import { renderForestPage } from './forest/forest-page.js'
import { renderGamePage } from './games/game-page.js'
import { renderConceptSelection } from './pages/concept-selection.js'
import { renderDiagnosticQuiz } from './pages/diagnostic-quiz.js'
import { renderHome } from './pages/home.js'
import { renderUpload } from './pages/upload.js'

const views = new Map([
  ['upload', renderUpload],
  ['quiz', renderDiagnosticQuiz],
  ['concepts', renderConceptSelection],
  ['games', renderGamePage],
  ['forest', renderForestPage],
])

const view = new URLSearchParams(location.search).get('view')
const main = document.querySelector('main')
const render = view === null ? renderHome : views.get(view)

if (render) {
  const current = [...document.querySelectorAll('nav a[data-view]')].find((link) => link.dataset.view === view)
  current?.setAttribute('aria-current', 'page')
  render(main)
} else {
  const title = document.createElement('h1')
  title.textContent = 'Page not found'
  main.append(title)
}
