import { API_BASE_URL } from "../shared/config.js";
const route = '/api/animation'

function animationUrl(baseUrl) {
  if (!baseUrl.trim()) return API_BASE_URL + route

  let url
  try {
    url = new URL(baseUrl.trim())
  } catch {
    throw new Error('Enter a full HTTP or HTTPS backend base URL.')
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Use an HTTP or HTTPS backend base URL without credentials, a query, or a fragment.')
  }
  url.pathname = url.pathname.replace(/\/+$/, '') + route
  return url.href
}

export async function requestAnimation({ question, conceptId, context }, { baseUrl = '', timeoutMs = 60_000, sessionId, keepalive = false, engine = 'direct' } = {}) {
  if (typeof question !== 'string' || !question.trim()) {
    throw new Error('Enter a question to generate an animation.')
  }
  const payload = { question: question.trim(), engine }
  for (const [name, value] of Object.entries({ conceptId, context })) {
    if (value === undefined) continue
    if (typeof value !== 'string') throw new Error(name + ' must be a string.')
    if (value.trim()) payload[name] = value.trim()
  }

  const url = animationUrl(baseUrl)
  const body = JSON.stringify(payload)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let response
  let raw
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(sessionId ? { 'X-Animation-Session': sessionId } : {}) },
      body,
      keepalive: keepalive && new TextEncoder().encode(body).length < 60_000,
      // The public route uses server-side Gemini credentials.
      credentials: 'omit',
      signal: controller.signal,
    })
    raw = await response.text()
  } catch (error) {
    if (controller.signal.aborted) throw new Error('The animation request timed out. Try again.')
    if (response?.ok) throw new Error('The connection was interrupted while reading the animation response.', { cause: error })
    if (!response) {
      throw new Error('Could not reach the animation backend. Check the base URL, server, and browser cross-origin settings.', { cause: error })
    }
    // Keep the HTTP status if the error body could not be read.
  } finally {
    clearTimeout(timer)
  }

  let data
  try {
    data = JSON.parse(raw)
  } catch {
    if (response.ok) throw new Error('The animation backend returned malformed JSON.')
  }

  if (!response.ok) {
    const detail = (response.status < 500 || data?.error === 'The generated lesson did not contain a usable curve. Please retry.') && typeof data?.error === 'string'
      ? data.error.trim().slice(0, 300)
      : ''
    throw new Error('Animation backend returned HTTP ' + response.status + '.' + (detail ? ' ' + detail : ''))
  }
  return data
}
