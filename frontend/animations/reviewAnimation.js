import {rollingPlan} from './rollingLesson.js';
import { validateTemplateLesson } from './templateContract.js'
import { requestAnimation } from './animationApi.js'
import { lessonQualityIssue } from './lessonQuality.js'
import { validateVisual } from './visualRenderer.js'

const CACHE_KEY = 'knowledge-forest:animation-cache-v1'
const SESSION_KEY = 'knowledge-forest:animation-session-v1'
const MAX_ENTRIES = 12
const MAX_BYTES = 1_000_000
const TTL_MS = 14 * 24 * 60 * 60 * 1000
const pending = new Map()

export function reviewPayload(concept) {
  return {
    conceptId: String(concept.id),
    question: 'Explain ' + concept.title + (concept.mistakes.length ? ' in a short visual lesson addressing my mistakes.' : ' in a short visual lesson.'),
    context: [concept.summary, ...(concept.mistakes.length ? [] : (concept.sourceQuestions || []).map(q => 'Question: ' + q)), ...concept.mistakes.map(m => `Question: ${m.prompt}\nI answered: ${m.selected}\nCorrect: ${m.expected}`)].filter(Boolean).join('\n')
  }
}

function sessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_KEY)
    if (!id) {
      id = crypto.randomUUID()
      sessionStorage.setItem(SESSION_KEY, id)
    }
    return id
  } catch { return undefined }
}

async function cacheId(payload) {
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(['scientific-v3.2',payload])))
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
  } catch { return null }
}
function entries() {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || '[]')
    return Array.isArray(saved) ? saved.filter(e => e && e.expires > Date.now()) : []
  } catch { return [] }
}
function remember(key, spec) {
  if (!key) return
  try {
    const list = [{ key, expires: Date.now() + TTL_MS, spec }, ...entries().filter(e => e.key !== key)].slice(0, MAX_ENTRIES)
    while (list.length > 1 && JSON.stringify(list).length > MAX_BYTES) list.pop()
    if (JSON.stringify(list).length <= MAX_BYTES) localStorage.setItem(CACHE_KEY, JSON.stringify(list))
  } catch { /* Quiz storage is more important; generation still works. */ }
}
function checked(spec, payload) {
  if (spec?.conceptId !== payload.conceptId) throw new Error('The generated lesson did not match the selected concept.')
  const validated = validateVisual(spec)
  if(validated.engine!=='v3')throw new Error('Outdated animation format. Please retry.')
  if(validated.presentation==='template')return validateTemplateLesson(validated)
  if(validated.presentation!=='computed')throw new Error('Unknown animation format.')
  const issue = lessonQualityIssue(validated, payload.question, payload.context)
  if (issue) throw new Error('The lesson could not be verified. Please retry.')
  return validated
}

export async function requestReviewAnimation(concept, { prefetch = false } = {}) {
  const payload = reviewPayload(concept)
  // Route the actual quiz context, not just the prewritten example URL.
  const plan=rollingPlan(payload);
  if(plan)return validateTemplateLesson({engine:'v3',presentation:'template',fallback:false,conceptId:payload.conceptId,title:String(concept.title).slice(0,100),description:plan.description,renderer:'svg',steps:plan.steps.map(s=>({...s,duration:5500,objects:[]}))});
  const key = await cacheId(payload)
  const cached = key && entries().find(e => e.key === key)
  if (cached) {
    try { return checked(cached.spec, payload) } catch { /* Corrupted entry: fetch again. */ }
  }
  const inflightKey = key || JSON.stringify(payload)
  if (pending.has(inflightKey)) return pending.get(inflightKey)
  const promise = requestAnimation(payload, { sessionId: sessionId(), keepalive: prefetch })
    .then(spec => checked(spec, payload))
    .catch(() => localRecap(concept,payload))
    .then(spec => { if(!spec.fallback)remember(key, spec); return spec })
    .finally(() => pending.delete(inflightKey))
  pending.set(inflightKey, promise)
  return promise
}

function localRecap(concept,payload){
  const cut=(v,n)=>[...String(v||'').trim()].slice(0,n).join('')
  const steps=concept.mistakes.slice(0,2).map(m=>({duration:6000,description:cut(m.prompt+' — Quiz answer key: '+m.expected,500),objects:[],panel:{kind:'comparison',heading:'Return to your quiz',items:[{label:'Your answer',value:cut(m.selected,110)||'No answer'},{label:'Quiz answer key',value:cut(m.expected,110)||'Unavailable'}]}}))
  if(!steps.length)steps.push({duration:5000,description:cut(concept.summary,500)||'The animation service is unavailable. Please retry.',objects:[],panel:{kind:'guided',heading:'Review the concept',items:[{label:'Topic',value:cut(concept.title,110)||'Concept'},{label:'Next step',value:'Retry for a full explanation.'}]}})
  return validateTemplateLesson({engine:'v3',presentation:'template',fallback:true,conceptId:payload.conceptId,title:cut(concept.title,100)||'Concept review',description:'Quiz recap · full animation unavailable. Retry for the explanation.',renderer:'svg',steps})
}
