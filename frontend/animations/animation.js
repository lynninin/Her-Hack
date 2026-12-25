import { createVisualRenderer, validateVisual } from './visualRenderer.js'
import { drawScenery, drawGuide } from './pixelArt.js'
import { loadVisualSchema, validatePlaygroundJson } from './playgroundValidation.js'
import { requestAnimation } from './animationApi.js'
import { getLatestBattle, getQuizHistory, getHistoricalBattle, summarize } from '../shared/learning.js'
import { isAnimationReviewed, markAnimationReviewed } from '../forest/database.js'
import { sampleQuiz } from '../games/sampleQuiz.js'
import { createReviewTracker } from './reviewProgress.js'

export const ANIMATION_COMPLETE_EVENT = 'animation:complete'

const lessonMeta = {
  'linked-list-insertion': { subject: 'Computer science', glyph: '↪' },
  'balanced-forces': { subject: 'Physics', glyph: '↔' },
  'historical-timeline': { subject: 'Humanities', glyph: '◇' },
}

const get = (id) => document.getElementById(id)
const elements = {
  menu: get('quest-options'), title: get('lesson-title'), description: get('lesson-description'),
  svg: get('lesson-svg'), loadStatus: get('animation-load-status'),
  step: get('step-description'), label: get('step-label'), progress: get('step-progress'),
  svgTitle: get('svg-title'), svgDescription: get('svg-description'),
  play: get('play'), previous: get('previous'), next: get('next'), replay: get('replay'), speed: get('speed'),
}

const renderer = elements.svg && createVisualRenderer(elements.svg)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let bundledButtons = []
let lesson
let loadRevision = 0
let completionSent = false
let stepIndex = 0
let elapsed = 0
let rate = 1
let playing = false
let finished = false
let frame
let timestamp
let transition
let activeReview
let reviewTracker
let lessons = []
let reviewRevision = 0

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
  reviewTracker?.visit(index)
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
        completeLesson()
      }
    }
  }

  if (playing || transition) requestFrame()
  else timestamp = undefined
}

function completeLesson() {
  playing = false
  finished = true
  updateControls()
  if (reviewTracker?.isComplete(stepIndex)) announceCompletion()
}
function sampleReview(spec) {
  const concept = sampleQuiz.concepts.find(c => c.id === spec.conceptId)
  return concept ? { subject: sampleQuiz.subject, conceptId: concept.id, title: spec.title, descriptor: concept } : undefined
}
function updateReviewStatus(message = '') {
  const status = get('review-status')
  const reviewed = activeReview && isAnimationReviewed(activeReview.subject, activeReview.conceptId, activeReview.descriptor)
  status.textContent = message || (reviewed ? 'Reviewed ✓ — saved to My Forest.' : '')
  status.hidden = !status.textContent
  const practice = get('study-quest-practice')
  const selected = getHistoricalBattle(new URLSearchParams(location.search).get('attempt')) || getLatestBattle()
  const battle = selected && activeReview && selected.quiz.subject === activeReview.subject && selected.quiz.concepts.some(c => String(c.id) === String(activeReview.conceptId) && c.title === activeReview.descriptor?.title) ? selected : null
  practice.href = battle ? '../battle.html?retry=' + encodeURIComponent(battle.attemptId) : '../battle.html?new=1'
  practice.textContent = battle ? 'Retry this quiz' : 'Start a quiz'
  practice.hidden = !reviewed
}
function refreshBundledLabels() {
  bundledButtons.forEach((button, index) => {
    const review = sampleReview(lessons[index])
    const mark = button.querySelector('.quest-review-marker')
    mark.hidden = !(review && isAnimationReviewed(review.subject, review.conceptId, review.descriptor))
  })
}
function announceCompletion() {
  if (completionSent) return
  completionSent = true
  const { conceptId, title, steps } = lesson
  elements.svg.dispatchEvent(new CustomEvent(ANIMATION_COMPLETE_EVENT, {
    bubbles: true,
    detail: { conceptId, title, stepCount: steps.length },
  }))
}

function chooseLesson(spec, selectedButton, review = sampleReview(spec)) {
  activeReview = review
  reviewTracker = createReviewTracker(spec.steps.length)
  updateReviewStatus()
  cancelFrame()
  lesson = spec
  completionSent = false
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

function showLoadState(state, message = '') {
  elements.loadStatus.dataset.state = state
  elements.loadStatus.textContent = message
  elements.loadStatus.hidden = !message
  elements.svg.setAttribute('aria-busy', String(state === 'loading'))
}

function replaceLesson(spec, selectedButton) {
  reviewRevision++
  loadRevision++
  showLoadState('')
  chooseLesson(spec, selectedButton)
}

export async function loadAnimation(visualSpec, review = undefined) {
  if (!renderer) throw new Error('Mount the animation page before loading a lesson.')
  const revision = ++loadRevision
  showLoadState('loading', 'Loading animation…')

  try {
    const spec = structuredClone(await visualSpec)
    if (revision !== loadRevision) return false
    const schema = await loadVisualSchema()
    if (revision !== loadRevision) return false
    const errors = validatePlaygroundJson(spec, schema)
    if (errors.length) throw new Error(errors[0])

    chooseLesson(spec, undefined, review ? { ...review, title: spec.title } : sampleReview(spec))
    showLoadState('')
    return true
  } catch (error) {
    if (revision !== loadRevision) return false
    const failure = error instanceof Error ? error : new Error(String(error))
    showLoadState('error', 'Could not load animation. ' + failure.message)
    throw failure
  }
}

function moveStep(index) {
  cancelFrame()
  enterStep(index, true)
  if (reviewTracker?.isComplete(index)) completeLesson()
  if (playing || transition) requestFrame()
}

function replay() {
  cancelFrame()
  completionSent = false
  reviewTracker = createReviewTracker(lesson.steps.length)
  playing = true
  enterStep(0, false)
  requestFrame()
}

function connectControls() {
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
}

async function start() {
  drawScenery(get('scenery'))
  drawGuide(get('guide-portrait'))
  const sources = ['./mockVisuals.json', './mocks/balanced-forces.json', './mocks/historical-timeline.json']
  lessons = await Promise.all(sources.map(async (source) => {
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
    const mark = document.createElement("small")
    mark.className = "quest-review-marker"; mark.textContent = "Reviewed ✓"; mark.hidden = true
    copy.append(title, subject, mark)
    button.append(glyph, copy)
    button.addEventListener('click', () => replaceLesson(spec, button))
    return button
  })

  elements.menu.append(...bundledButtons)
  refreshBundledLabels()
  if (!lesson) chooseLesson(lessons[0], bundledButtons[0])
  renderBattleResults(true)
}

function historyReplace(url) { window.history.replaceState(null,"",url); }
function renderBattleResults(autoSelect = false) {
  const container = get('battle-results')
  const params = new URLSearchParams(location.search)
  const battle = getHistoricalBattle(params.get("attempt")) || getLatestBattle()
  container.replaceChildren()
  const heading = document.createElement('h2')
  heading.textContent = 'Review queue'
  container.append(heading)
  const history = getQuizHistory()
  if (history.length > 1) {
    const select = document.createElement('select')
    select.setAttribute('aria-label','Quiz attempt')
    for (const [i,entry] of history.entries()) {
      const option = document.createElement('option')
      option.value = entry.attemptId
      option.textContent = `${entry.quiz.subject || 'Study material'} · Quiz ${history.length - i} · ${summarize(entry.quiz,entry.answers).accuracy}%`
      option.selected = entry.attemptId === battle?.attemptId
      select.append(option)
    }
    select.addEventListener('change', () => {
      ++reviewRevision
      const url = new URL(location.href)
      url.searchParams.set('attempt',select.value)
      url.searchParams.delete('concept')
      historyReplace(url)
      renderBattleResults()
    })
    container.append(select)
  }
  const summary = document.createElement('p')
  container.append(summary)
  if (!battle) {
    summary.textContent = 'No quiz results yet.'
    const link = document.createElement('a')
    link.href = '../battle.html'; link.className = 'kf-action'; link.textContent = 'Go to Battle →'
    container.append(link)
    return
  }
  const result = summarize(battle.quiz, battle.answers)
  summary.textContent = `${battle.quiz.subject || 'Study material'} · ${result.correct}/${result.answered} correct · ${result.accuracy}% accuracy`
  const detail = document.createElement('p')
  detail.textContent = result.weak.length ? 'Missed concepts' : 'No missed concepts.'
  container.append(detail)
  const list = document.createElement('div'); list.className = 'kf-review-list'; container.append(list)
  for (const concept of result.weak) {
    const reviewed = isAnimationReviewed(battle.quiz.subject, concept.id, concept)
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = `${concept.title} · ${Math.round(concept.correct / concept.answered * 100)}%${reviewed ? ' · Reviewed ✓' : ''}`
    button.addEventListener('click', async () => {
      const revision = ++reviewRevision
      button.disabled = true
      try {
        const local = battle.quiz.quizId === 'local-sample' && lessons.find(l => l.conceptId === concept.id)
        const response = local || requestAnimation({
          conceptId: concept.id,
          question: 'Explain ' + concept.title + ' in a short visual lesson addressing my mistakes.',
          context: [concept.summary, ...concept.mistakes.map(m => `Question: ${m.prompt}\nI answered: ${m.selected}\nCorrect: ${m.expected}`)].filter(Boolean).join('\n')
        }).then(spec => {
          if (spec.conceptId !== concept.id) throw new Error('The generated lesson did not match the selected concept.')
          return spec
        })
        const review = { subject: battle.quiz.subject, conceptId: concept.id, descriptor: concept }
        if (revision === reviewRevision) await loadAnimation(response, review)
      } catch { /* loadAnimation shows the error; clicking the button retries. */ }
      finally { button.disabled = false }
    })
    list.append(button)
    if (autoSelect && new URLSearchParams(location.search).get('concept') === concept.id) button.click()
  }
}
if (renderer) {
  connectControls()
  get('lesson-svg').addEventListener(ANIMATION_COMPLETE_EVENT, ({detail}) => {
    if (!activeReview || detail.conceptId !== activeReview.conceptId || detail.title !== activeReview.title) return
    if (markAnimationReviewed(activeReview.subject, activeReview.conceptId, activeReview.descriptor)) {
      updateReviewStatus()
      refreshBundledLabels()
      renderBattleResults()
    } else updateReviewStatus('Could not save review. Check that browser storage is enabled.')
  })
  if (new URLSearchParams(location.search).get('from') === 'battle') {
    const back = get('quest-back-link')
    back.href = '../battle.html'
    back.textContent = '← Battle Challenge'
  }
  start().catch((error) => {
    renderBattleResults()
    if (lesson) return
    elements.title.textContent = 'Quest log unavailable'
    elements.description.textContent = error.message
    elements.step.textContent = 'Open this page through Live Server and reload to try again.'
  })
}
