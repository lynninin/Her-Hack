import {hasMeaningfulDiagram} from '../frontend/animations/templateContract.js';
import { createHash } from 'node:crypto'

const MAX = 24
const TTL = 3 * 60_000
// Short-lived, per-browser-session handoff for navigation during prefetch.
// No persisted server storage and no reuse across different browser sessions.
export function createAnimationReuse(generate, { now = Date.now } = {}) {
  const jobs = new Map()
  return function getLesson(session, input) {
    if (typeof session !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(session)) return generate(input)
    const key = createHash('sha256').update(JSON.stringify([session, input])).digest('hex')
    for (const [id, job] of jobs) if (job.expires <= now()) jobs.delete(id)
    const existing = jobs.get(key)
    if (existing) return existing.promise
    if (jobs.size >= MAX) return generate(input) // Never evict a live handoff or reject normal generation.
    const entry = { expires: now() + TTL, promise: null }
    entry.promise = Promise.resolve().then(() => generate(input)).then(
      lesson => { if(lesson?.fallback||(lesson?.presentation==='template'&&!hasMeaningfulDiagram(lesson)))jobs.delete(key);else entry.expires = now() + TTL; return lesson },
      error => { jobs.delete(key); throw error }
    )
    jobs.set(key, entry)
    return entry.promise
  }
}
