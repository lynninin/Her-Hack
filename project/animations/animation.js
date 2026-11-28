import { createVisualRenderer, validateVisual } from './visualRenderer.js'
import { drawScenery, drawGuide } from './pixelArt.js'
import { connectPlayground } from './playground.js'

const lessonMeta = {
  'linked-list-insertion': { subject: 'Computer science', glyph: '↪' },
  'balanced-forces': { subject: 'Physics', glyph: '↔' },
  'historical-timeline': { subject: 'Humanities', glyph: '◇' },
}

const get = (id) => document.getElementById(id)
const elements = {
  menu: get('quest-options'), title: get('lesson-title'), description: get('lesson-description'),
  step: get('step-description'), label: get('step-label'), progress: get('step-progress'),
  svgTitle: get('svg-title'), svgDescription: get('svg-description'),
  play: get('play'), previous: get('previous'), next: get('next'), replay: get('replay'), speed: get('speed'),
}

const renderer = createVisualRenderer(get('lesson-svg'))
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let bundledButtons = []
let lesson
let stepIndex = 0
let elapsed = 0
let rate = 1
let playing = false
let finished = false
let frame
let timestamp
let transition

function requestFrame() {
  if (frame === undefined) frame = requestAnimationFrame(tick)
}

function cancelFrame() {
  if (frame !== undefined) cancelAnimationFrame(frame)
  frame = undefined
  timestamp = undefined
}

function currentObjects() {
  return lesson.steps[stepIndex].objects
}

function updateControls() {
  elements.play.textContent = playing ? 'Ⅱ Pause' : finished ? '▶ Play again' : '▶ Play'
  elements.play.disabled = false
  elements.previous.disabled = stepIndex === 0
  elements.next.disabled = stepIndex === lesson.steps.length - 1
  elements.replay.disabled = false
  elements.speed.disabled = false
  elements.label.textContent = 'Step ' + (stepIndex + 1) + ' / ' + lesson.steps.length
  elements.progress.max = lesson.steps.length
  elements.progress.value = stepIndex + 1
}

function announceStep() {
  const { description } = lesson.steps[stepIndex]
  elements.step.textContent = description
  elements.svgDescription.textContent = description
  updateControls()
}

function enterStep(index, animated) {
  const from = currentObjects()
  stepIndex = index
  elapsed = 0
  finished = false
  const to = currentObjects()
  const duration = animated && !reducedMotion.matches ? Math.min(620, lesson.steps[index].duration * 0.4) : 0
  transition = duration ? { from, to, duration, elapsed: 0 } : undefined
  renderer.draw(duration ? from : to, to, duration ? 0 : 1)
  announceStep()
}

function tick(now) {
  frame = undefined
  const delta = timestamp === undefined ? 0 : Math.min(now - timestamp, 100) * rate
  timestamp = now

  if (transition) {
    transition.elapsed += delta
    const fraction = Math.min(1, transition.elapsed / transition.duration)
    renderer.draw(transition.from, transition.to, fraction)
    if (fraction === 1) transition = undefined
  }

  if (playing) {
    elapsed += delta
    if (elapsed >= lesson.steps[stepIndex].duration) {
      if (stepIndex + 1 < lesson.steps.length) {
        enterStep(stepIndex + 1, true)
      } else {
        playing = false
        finished = true
        updateControls()
      }
    }
  }

  if (playing || transition) requestFrame()
  else timestamp = undefined
}

function chooseLesson(spec, selectedButton) {
  cancelFrame()
  lesson = spec
  playing = false
  rate = 1
  elements.speed.value = String(rate)
  stepIndex = 0
  elements.title.textContent = spec.title
  elements.description.textContent = spec.description
  elements.svgTitle.textContent = spec.title
  for (const button of bundledButtons) button.setAttribute('aria-pressed', String(button === selectedButton))
  enterStep(0, false)
}

function moveStep(index) {
  cancelFrame()
  enterStep(index, true)
  if (playing || transition) requestFrame()
}

function replay() {
  cancelFrame()
  playing = true
  enterStep(0, false)
  requestFrame()
}

elements.play.addEventListener('click', () => {
  if (playing) {
    playing = false
    cancelFrame()
  } else if (finished) {
    replay()
    return
  } else {
    playing = true
    requestFrame()
  }
  updateControls()
})
elements.previous.addEventListener('click', () => moveStep(stepIndex - 1))
elements.next.addEventListener('click', () => moveStep(stepIndex + 1))
elements.replay.addEventListener('click', replay)
elements.speed.addEventListener('change', () => { rate = Number(elements.speed.value) })
connectPlayground(chooseLesson)

// Reserved for later integration. The default startup path only reads bundled JSON.
export async function fetchVisualFromApi(conceptId, { signal } = {}) {
  const response = await fetch('/api/visual', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conceptId }),
    signal,
  })
  if (!response.ok) throw new Error('Could not fetch lesson (' + response.status + ').')
  return validateVisual(await response.json())
}

async function start() {
  drawScenery(get('scenery'))
  drawGuide(get('guide-portrait'))
  const sources = ['./mockVisuals.json', './mocks/balanced-forces.json', './mocks/historical-timeline.json']
  const lessons = await Promise.all(sources.map(async (source) => {
    const response = await fetch(new URL(source, import.meta.url))
    if (!response.ok) throw new Error('The local quest log could not be loaded.')
    return validateVisual(await response.json())
  }))
  if (new Set(lessons.map((spec) => spec.conceptId)).size !== lessons.length) {
    throw new Error('Quest identifiers must be unique.')
  }

  bundledButtons = lessons.map((spec) => {
    const button = document.createElement('button')
    const glyph = document.createElement('span')
    const copy = document.createElement('span')
    const title = document.createElement('strong')
    const subject = document.createElement('small')
    const meta = lessonMeta[spec.conceptId] ?? { subject: 'Learning quest', glyph: '◇' }
    button.type = 'button'
    button.className = 'quest-button'
    button.setAttribute('aria-pressed', 'false')
    glyph.className = 'quest-glyph'
    glyph.setAttribute('aria-hidden', 'true')
    glyph.textContent = meta.glyph
    title.textContent = spec.title
    subject.textContent = meta.subject
    copy.append(title, subject)
    button.append(glyph, copy)
    button.addEventListener('click', () => chooseLesson(spec, button))
    return button
  })

  elements.menu.append(...bundledButtons)
  if (!lesson) chooseLesson(lessons[0], bundledButtons[0])
}

start().catch((error) => {
  if (lesson) return
  elements.title.textContent = 'Quest log unavailable'
  elements.description.textContent = error.message
  elements.step.textContent = 'Open this page through Live Server and reload to try again.'
})
