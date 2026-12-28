import {conciseCaption} from './conciseCaption.js';
import {questionsForConcept,descriptorForQuestion,questionReviewed,saveQuestionReview,selectQuestionForReview} from './questionReview.js'
import { renderTemplateFrame } from './templateRenderer.js'
import { validateTemplateLesson, hasMeaningfulDiagram, diagramKinds } from './templateContract.js'
import { createVisualRenderer, validateVisual } from './visualRenderer.js'
import { drawScenery, drawGuide } from './pixelArt.js'
import { loadVisualSchema, validatePlaygroundJson } from './playgroundValidation.js'
import { requestReviewAnimation } from './reviewAnimation.js'
import { requestAnimation } from './animationApi.js'
import { formatAcademicText } from '../shared/academicNotation.js'
import { getLatestBattle, getQuizHistory, getHistoricalBattle, summarize } from '../shared/learning.js'
import { isAnimationReviewed, markAnimationReviewed } from '../forest/database.js'
import { sampleQuiz } from '../games/sampleQuiz.js'
import { createReviewTracker } from './reviewProgress.js'
import { fitLessonToCanvas } from './sceneLayout.js'
import { usesDiagramStage } from './lessonQuality.js'

export const ANIMATION_COMPLETE_EVENT = 'animation:complete'

const get = (id) => document.getElementById(id)
const elements = {
  title: get('lesson-title'), description: get('lesson-description'),
  svg: get('lesson-svg'), loadStatus: get('animation-load-status'),
  step: get('step-description'), label: get('step-label'), progress: get('step-progress'),
  svgTitle: get('svg-title'), svgDescription: get('svg-description'),
  play: get('play'), previous: get('previous'), next: get('next'), replay: get('replay'), speed: get('speed'),
}

const notes = get('diagram-notes')
let lastNotes = ''
const renderer = elements.svg && createVisualRenderer(elements.svg, {onOverflow(texts) {
  const key=JSON.stringify(texts)
  if(key===lastNotes)return
  lastNotes=key
  const short=texts.filter(t=>t.length<=45).slice(0,3)
  notes.replaceChildren(...short.map(text=>{const item=document.createElement('li');item.textContent=text;return item}))
  notes.hidden=!short.length
}})
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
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
let panelAnimator
let panelPreview
let activeReview
let reviewTracker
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

function drawComputed(step,fraction){
  const frames=step.computedFrames;
  if(!frames)return;
  const t=Math.max(0,Math.min(1,fraction))*(frames.length-1),i=Math.floor(t);
  renderer.draw(frames[i],frames[Math.min(i+1,frames.length-1)],t-i,activeReview?.subject,true);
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
  const { description, formula } = lesson.steps[stepIndex]
  elements.step.textContent = conciseCaption(formatAcademicText(description, activeReview?.subject))
  const eq=get('step-formula')
  eq.textContent=formula?formatAcademicText(formula,activeReview?.subject):''
  eq.hidden=!formula
  elements.svgDescription.textContent = [elements.step.textContent,eq.textContent].filter(Boolean).join(' ')
  updateControls()
}

function enterStep(index, animated) {
  const from = currentObjects()
  const previousPanel=lesson.steps[stepIndex].panel
  stepIndex = index
  reviewTracker?.visit(index)
  elapsed = 0
  finished = false
  const to = currentObjects()
  if(lesson.presentation==='template'){
    transition=undefined
    panelPreview=undefined
    // Text-only worked stages belong below the cinema; keep the nearest
    // real diagram visible instead of replacing it with answer cards.
    const actual=lesson.steps[index].panel;
    const visual=diagramKinds.includes(actual.kind)?actual:
      [...lesson.steps.slice(0,index)].reverse().find(s=>diagramKinds.includes(s.panel.kind))?.panel||
      lesson.steps.slice(index+1).find(s=>diagramKinds.includes(s.panel.kind))?.panel;
    panelAnimator=renderTemplateFrame(get('template-screen'),visual||actual,{subject:activeReview?.subject,previous:previousPanel,fallback:lesson.fallback,animate:animated&&!reducedMotion.matches})
    if(panelAnimator&&animated&&!playing){if(reducedMotion.matches)panelAnimator(1);else panelPreview={elapsed:0,duration:1600}}
    announceStep()
    return
  }
  panelAnimator=undefined
  panelPreview=undefined
  if(lesson.steps[index].computedFrames){
    transition=undefined;
    panelAnimator=f=>drawComputed(lesson.steps[index],f);
    panelAnimator(reducedMotion.matches?1:0);
    if(animated&&!playing&&!reducedMotion.matches)panelPreview={elapsed:0,duration:2000};
    announceStep();
    return;
  }
  const duration = animated && !reducedMotion.matches ? Math.min(620, lesson.steps[index].duration * 0.4) : 0
  transition = duration ? { from, to, duration, elapsed: 0 } : undefined
  renderer.draw(duration ? from : to, to, duration ? 0 : 1, activeReview?.subject)
  announceStep()
}

function tick(now) {
  frame = undefined
  const delta = timestamp === undefined ? 0 : Math.min(now - timestamp, 100) * rate
  timestamp = now

  if (transition) {
    transition.elapsed += delta
    const fraction = Math.min(1, transition.elapsed / transition.duration)
    renderer.draw(transition.from, transition.to, fraction, activeReview?.subject)
    if (fraction === 1) transition = undefined
  }

  if (panelPreview&&!playing){panelPreview.elapsed+=delta;panelAnimator?.(Math.min(1,panelPreview.elapsed/panelPreview.duration));if(panelPreview.elapsed>=panelPreview.duration)panelPreview=undefined}
  if (playing) {
    panelPreview=undefined
    elapsed += delta
    if(panelAnimator)panelAnimator(reducedMotion.matches?1:Math.min(1,elapsed/lesson.steps[stepIndex].duration))
    if (elapsed >= lesson.steps[stepIndex].duration) {
      if (stepIndex + 1 < lesson.steps.length) {
        enterStep(stepIndex + 1, true)
      } else {
        completeLesson()
      }
    }
  }

  if (playing || transition || panelPreview) requestFrame()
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
  const reviewedQuestion=activeReview?.questionId!==undefined&&questionReviewed(activeReview.attemptId,activeReview.questionId)
  status.textContent = message || (reviewed ? 'Reviewed ✓ — saved to My Forest.' : reviewedQuestion?'Question reviewed ✓':'')
  status.hidden = !status.textContent
  const practice = get('study-quest-practice')
  const selected = getHistoricalBattle(new URLSearchParams(location.search).get('attempt')) || getLatestBattle()
  const battle = selected && activeReview && selected.quiz.subject === activeReview.subject && selected.quiz.concepts.some(c => String(c.id) === String(activeReview.conceptId) && c.title === activeReview.descriptor?.title) ? selected : null
  practice.href = battle ? '../battle.html?retry=' + encodeURIComponent(battle.attemptId) : '../battle.html?new=1'
  practice.textContent = battle ? 'Retry this quiz' : 'Start a quiz'
  practice.hidden = !reviewed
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

// A provider outage is not a completed lesson. Preserve the quiz and show
// a compact actionable state, instead of a full-size blank cinema or article.
function showReviewNotes(spec, review) {
  cancelFrame(); playing=false; transition=undefined; panelAnimator=undefined; panelPreview=undefined;
  lesson=spec; activeReview=review; reviewTracker=undefined; renderer.reset();
  get('lesson-panel').hidden=false;
  get('lesson-content').hidden=true;
  get('template-screen').hidden=true;
  elements.svg.closest('.stage').hidden=true;
  elements.svg.closest('.stage').classList.remove('template-stage');
  const panel=get('source-review');
  const heading=document.createElement('h2');
  heading.textContent='Animation not ready';
  const status=document.createElement('p');
  status.textContent='Your quiz is saved. Try generating the visual again.';
  const retry=document.querySelector('.cinema-retry');
  const button=document.createElement('button');button.type='button';button.className='source-retry';button.textContent='Retry animation';
  button.addEventListener('click',()=>retry?.click());
  panel.replaceChildren(heading,status);
  // Only a short, complete answer from the original quiz, never generated
  // prose, clipped mathematical expressions, or a question dump.
  const answer=review?.descriptor?.questionReview?.expected;
  if(typeof answer==='string'&&answer.trim()&&answer.length<=120){
    const saved=document.createElement('p');saved.className='source-correct';
    saved.textContent='Saved answer: '+formatAcademicText(answer,review?.subject);
    panel.append(saved);
  }
  if(retry){retry.hidden=false;panel.append(button)}
  panel.hidden=false;
  showLoadState('');
}
function chooseLesson(spec, review = sampleReview(spec)) {
  if(spec.presentation==='template'&&!hasMeaningfulDiagram(spec)){showReviewNotes(spec,review);return}
  get('source-review').hidden=true;
  elements.svg.closest('.stage').hidden=false;
  get("lesson-panel").hidden = false
  get("lesson-content").hidden = false
  activeReview = review
  reviewTracker = spec.fallback ? undefined : createReviewTracker(spec.steps.length)
  updateReviewStatus()
  cancelFrame()
  renderer.reset()
  get('template-screen').hidden=spec.presentation!=='template'
  elements.svg.closest('.stage').classList.toggle('template-stage',spec.presentation==='template')
  lesson = fitLessonToCanvas(spec)
  elements.svg.closest('.stage').classList.toggle('is-diagram',usesDiagramStage(spec))
  completionSent = false
  playing = false
  rate = 1
  elements.speed.value = String(rate)
  stepIndex = 0
  elements.title.textContent = formatAcademicText(spec.title, activeReview?.subject)
  elements.description.textContent = conciseCaption(formatAcademicText(spec.description, activeReview?.subject))
  elements.svgTitle.textContent = elements.title.textContent
  enterStep(0, false)
}

function showLoadState(state, message = '') {
  elements.loadStatus.dataset.state = state
  elements.loadStatus.textContent = message
  elements.loadStatus.hidden = !message
  elements.svg.setAttribute('aria-busy', String(state === 'loading'))
}

function resetLesson() {
  ++reviewRevision
  ++loadRevision
  cancelFrame()
  playing = false
  transition = undefined
  panelAnimator=undefined
  panelPreview=undefined
  lesson = undefined
  activeReview = undefined
  reviewTracker = undefined
  get('lesson-content').hidden = true
  get('source-review').hidden=true
  elements.svg.closest('.stage').hidden=false
  renderer.reset()
  get('template-screen').hidden=true
  elements.svg.closest('.stage').classList.remove('template-stage')
  elements.svgTitle.textContent = 'Educational animation'
  elements.svgDescription.textContent = ''
  showLoadState('idle', 'Choose a concept')
}

export async function loadAnimation(visualSpec, review = undefined) {
  if (!renderer) throw new Error('Mount the animation page before loading a lesson.')
  const revision = ++loadRevision
  get('lesson-panel').hidden = false
  get('lesson-content').hidden = true
  get('source-review').hidden=true
  elements.svg.closest('.stage').hidden=false
  elements.title.textContent = formatAcademicText(review?.descriptor?.title || 'Animation', review?.subject)
  elements.description.textContent = ''
  showLoadState('loading', 'Preparing your animation…')

  try {
    const [rawSpec, schema] = await Promise.all([visualSpec, loadVisualSchema(), document.fonts?.load('400 22px Lora').catch(() => {})])
    const spec = structuredClone(rawSpec)
    if (revision !== loadRevision) return false
    if(spec.presentation==='template')validateTemplateLesson(spec)
    const errors = validatePlaygroundJson(spec, schema)
    if (errors.length) throw new Error(errors[0])

    chooseLesson(spec, review ? { ...review, title: spec.title } : sampleReview(spec))
    if(!spec.fallback && (spec.presentation!=='template'||hasMeaningfulDiagram(spec)))showLoadState('')
    return true
  } catch (error) {
    if (revision !== loadRevision) return false
    const failure = error instanceof Error ? error : new Error(String(error))
    if(review)showReviewNotes(undefined,review);else showLoadState('error', 'Visual unavailable. Try again.')
    throw failure
  }
}

function moveStep(index) {
  cancelFrame()
  enterStep(index, true)
  if (reviewTracker?.isComplete(index)||(lesson.fallback&&index===lesson.steps.length-1)) completeLesson()
  if (playing || transition || panelPreview) requestFrame()
}

function replay() {
  cancelFrame()
  completionSent = false
  reviewTracker = lesson.fallback ? undefined : createReviewTracker(lesson.steps.length)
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

const sampleSources = {
  'linked-list-insertion': './mockVisuals.json',
  'balanced-forces': './mocks/balanced-forces.json',
  'historical-timeline': './mocks/historical-timeline.json'
}
async function loadSample(conceptId) {
  const source = sampleSources[conceptId]
  if (!source) throw new Error('Sample animation unavailable.')
  const response = await fetch(new URL(source, import.meta.url))
  if (!response.ok) throw new Error('Sample animation unavailable.')
  return validateVisual(await response.json())
}
function start() {
  drawScenery(get('scenery'))
  drawGuide(get('guide-portrait'))
  // A read-only demonstration of the computed example; never changes quiz or review state.
  const example=new URLSearchParams(location.search).get('example')
  const demoEngine=new URLSearchParams(location.search).get('mode')==='gemini'?'hybrid':'v3'
  const demo={
    oop:{conceptId:'oop-example',question:'Explain Constructors and Destructors in a short visual lesson.'},
    projectile:{conceptId:'projectile-example',question:'Explain Projectile motion in a short visual lesson.'},
    pendulum:{conceptId:'pendulum-example',question:'Explain Simple pendulum in a short visual lesson.'},
    wave:{conceptId:'wave-example',question:'Explain Travelling wave in a short visual lesson.'},
    rolling:{conceptId:'rolling-example',question:'Explain Rotational kinetic energy in a short visual lesson addressing my mistakes.',context:'Question: A solid disk and a thin hoop roll without slipping down the same incline. Which reaches the bottom first?\nI answered: Both arrive together because mass and radius cancel.\nCorrect: The solid disk reaches the bottom first.'},
    forces:{conceptId:'force-example',question:'Explain Balanced forces in a short visual lesson.'},
    graph:{conceptId:'graph-example',question:'Plot the function f(x) = x^2 - 2 on [-3,3].'},
    matrix:{conceptId:'matrix-example',question:'Explain Matrix transformation in a short visual lesson.',context:'Question: What does the matrix [[2,0],[0,1]] do to the vector (3,4)?\nI answered: (3,8)\nCorrect: (6,4)'}
  }[example]
  if(demo){
    get('battle-results').hidden=true
    void loadAnimation(requestAnimation(demo,{engine:demoEngine})).catch(()=>{})
    return
  }
  if(new URLSearchParams(location.search).get('example')==='finite-limit') {
    get('battle-results').hidden=true
    void loadAnimation(requestAnimation({conceptId:'finite-limit',question:"Evaluate the limit as x approaches 0 of (sin(x) − x) / x³ using L’Hôpital’s rule."},{engine:demoEngine})).catch(()=>{})
    return
  }
  if(new URLSearchParams(location.search).get('example')==='polar-rose') {
    get('battle-results').hidden=true
    void loadAnimation(requestAnimation({conceptId:'polar-rose-area',question:'Find the area of one petal of r = 3 cos(2θ).',context:'Question: Find the area of one petal of r = 3 cos(2θ).\nI answered: 9π/2\nCorrect: 9π/8'},{engine:demoEngine})).catch(()=>{})
    return
  }
  renderBattleResults(true)
}

function historyReplace(url) { window.history.replaceState(null,"",url); }
function renderBattleResults(autoSelect = false) {
  const container = get('battle-results')
  const params = new URLSearchParams(location.search)
  const battle = getHistoricalBattle(params.get('attempt')) || getLatestBattle()
  container.replaceChildren()
  const history = getQuizHistory()
  function field(labelText, select) {
    const label = document.createElement('label')
    label.className = 'cinema-field'
    const name = document.createElement('span')
    name.textContent = labelText
    label.append(name, select)
    container.append(label)
  }
  const attempt = document.createElement('select')
  attempt.setAttribute('aria-label','Quiz attempt')
  if (!history.length) {
    attempt.add(new Option('No quizzes yet',''))
    attempt.disabled = true
  } else {
    for (const [i,entry] of history.entries()) {
      const accuracy = summarize(entry.quiz,entry.answers).accuracy
      const option = new Option(`${entry.quiz.subject || 'Study material'} · Quiz ${history.length-i}${accuracy===null?'':' · '+accuracy+'%'}`, entry.attemptId)
      option.selected = entry.attemptId === battle?.attemptId
      attempt.add(option)
    }
    attempt.addEventListener('change', () => {
      resetLesson()
      const url = new URL(location.href)
      url.searchParams.set('attempt',attempt.value)
      url.searchParams.delete('concept')
      url.searchParams.delete('question')
      historyReplace(url)
      renderBattleResults()
    })
  }
  field('Quiz', attempt)
  const select = document.createElement('select')
  select.id = 'concept-select'
  select.setAttribute('aria-label','Concept')
  const placeholder = new Option(battle?'Choose a concept':'No concepts yet','')
  select.add(placeholder)
  field('Concept',select)
  if (!battle) {
    select.disabled = true
    const link = document.createElement('a')
    link.href = '../battle.html'; link.className = 'kf-action'; link.textContent = 'Start a quiz →'
    container.append(link)
    showLoadState('idle','Complete a Battle to unlock lessons')
    return
  }
  const result = summarize(battle.quiz, battle.answers)
  const weakIds = new Set(result.weak.map(c=>c.id))
  const other = result.concepts.filter(c=>!weakIds.has(c.id))
  function group(label, concepts) {
    if (!concepts.length) return
    const options = document.createElement('optgroup')
    options.label = label
    for (const concept of concepts) {
      const reviewed = isAnimationReviewed(battle.quiz.subject, concept.id, concept)
      const text = formatAcademicText(concept.title, battle.quiz.subject) + (reviewed?' · Reviewed ✓':'')
      options.append(new Option(text,concept.id))
    }
    select.append(options)
  }
  group('To review',result.weak)
  group('Other concepts',other)
  const chosen = result.concepts.find(c=>c.id===params.get('concept'))
  if (chosen) select.value=chosen.id
  const questionSelect=document.createElement('select')
  questionSelect.setAttribute('aria-label','Quiz question')
  function populateQuestions(preferred=''){
    questionSelect.replaceChildren()
    const selectedQuestions=questionsForConcept(battle,select.value)
    for(const q of selectedQuestions){
      const number=battle.quiz.questions.indexOf(q)+1
      const answered=Object.hasOwn(battle.answers,q.id),correct=answered&&battle.answers[q.id]===q.correctIndex
      const status=questionReviewed(battle.attemptId,q.id)?' · Reviewed ✓':answered?(correct?' · Correct':' · To review'):''
      const prompt=formatAcademicText(q.prompt||q.question||'',battle.quiz.subject)
      questionSelect.add(new Option('Q'+number+' · '+prompt+status,String(q.id)))
    }
    questionSelect.disabled=!selectedQuestions.length
    if(!selectedQuestions.length)questionSelect.add(new Option('Concept overview',''))
    const initial=selectQuestionForReview(battle,select.value,preferred);
    if(initial)questionSelect.value=String(initial.id)
  }
  populateQuestions(params.get('question')||'')
  field('Question',questionSelect)
  const retry = document.createElement('button')
  retry.type='button';retry.textContent='Try again';retry.className='cinema-retry';retry.hidden=true
  container.append(retry)
  async function loadConcept(force=false) {
    resetLesson()
    retry.hidden=true
    const concept=result.concepts.find(c=>c.id===select.value)
    const url=new URL(location.href)
    if(!concept){url.searchParams.delete('concept');url.searchParams.delete('question');historyReplace(url);return}
    url.searchParams.set('concept', concept.id)
    const questions=questionsForConcept(battle,concept.id)
    const question=questions.find(q=>String(q.id)===questionSelect.value)
    if(question)url.searchParams.set('question',String(question.id));else url.searchParams.delete('question')
    historyReplace(url)
    const revision=reviewRevision
    try {
      const descriptor=descriptorForQuestion(concept,battle,question)
      const response=requestReviewAnimation(descriptor,{force:force===true})
      const review={subject:battle.quiz.subject,conceptId:concept.id,descriptor,attemptId:battle.attemptId,questionId:question?.id,questionIds:questions.map(q=>q.id)}
      if(revision===reviewRevision){await loadAnimation(response,review);if(revision===reviewRevision&&lesson?.fallback&&get('source-review').hidden)retry.hidden=false}
    } catch {if(revision===reviewRevision)retry.hidden=false}
  }
  select.addEventListener('change',()=>{populateQuestions();void loadConcept()})
  questionSelect.addEventListener('change',()=>void loadConcept())
  retry.addEventListener('click',()=>loadConcept(true))
  if(autoSelect&&chosen)void loadConcept()
}

if (renderer) {
  connectControls()
  get('lesson-svg').addEventListener(ANIMATION_COMPLETE_EVENT, ({detail}) => {
    if (!activeReview || detail.conceptId !== activeReview.conceptId || detail.title !== activeReview.title) return
    if(activeReview.questionId!==undefined){
      if(!saveQuestionReview(activeReview.attemptId,activeReview.questionId)){updateReviewStatus('Could not save review. Check your browser storage.');return}
      if(!activeReview.questionIds.every(id=>questionReviewed(activeReview.attemptId,id))){
        updateReviewStatus('Question reviewed ✓');renderBattleResults();return;
      }
    }
    if (markAnimationReviewed(activeReview.subject, activeReview.conceptId, activeReview.descriptor)) {
      updateReviewStatus()
      renderBattleResults()
    } else updateReviewStatus('Could not save review. Check that browser storage is enabled.')
  })
  if (new URLSearchParams(location.search).get('from') === 'battle') {
    const back = get('quest-back-link')
    back.href = '../battle.html'
    back.textContent = '← Battle Challenge'
  }
  start()
  // Another tab can finish a quiz or review a concept while this page is open.
  window.addEventListener('storage', event => {
    if(['polar-rose','finite-limit','oop','forces','matrix','graph','rolling','projectile','pendulum','wave'].includes(new URLSearchParams(location.search).get('example'))) return
    if (event.key === 'knowledge-forest:learning-v1') {
      resetLesson()
      renderBattleResults(true)
    } else if (event.key === 'knowledge-forest:subjects') {
      if (activeReview) updateReviewStatus()
      renderBattleResults()
    }
  })
}
