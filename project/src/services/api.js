let mockDataRequest

async function post(endpoint, data) {
  if (!new URLSearchParams(location.search).has('live-api')) {
    mockDataRequest ??= fetch(new URL('../shared/mockData.json', import.meta.url))
      .then((response) => {
        if (!response.ok) throw new Error('Could not load mock data.')
        return response.json()
      })
      .catch((error) => {
        mockDataRequest = undefined
        throw error
      })
    const mockData = await mockDataRequest
    const responses = {
      extract: { concepts: mockData.concepts },
      quiz: mockData.diagnosticQuiz,
      analyze: mockData.quizAnalysis,
      visual: mockData.visualSpec,
      game: mockData.gameSpec,
    }
    return structuredClone(responses[endpoint])
import mockData from '../shared/mockData.json'

const mockResponses = {
  extract: { concepts: mockData.concepts },
  quiz: mockData.diagnosticQuiz,
  analyze: mockData.quizAnalysis,
  visual: mockData.visualSpec,
  game: mockData.gameSpec,
}

async function post(endpoint, data) {
  if (import.meta.env.VITE_USE_MOCK_API !== 'false') {
    return structuredClone(mockResponses[endpoint])
  }

  const isFormData = data instanceof FormData
  const response = await fetch(`/api/${endpoint}`, {
    method: 'POST',
    headers: isFormData ? undefined : { 'Content-Type': 'application/json' },
    body: isFormData ? data : JSON.stringify(data),
  })

  if (!response.ok) {
    throw new Error(`Request to /api/${endpoint} failed (${response.status})`)
  }
  return response.json()
}

export const extractConcepts = (file) => {
  const form = new FormData()
  form.append('file', file)
  return post('extract', form)
}

export const generateQuiz = (conceptIds) => post('quiz', { conceptIds })
export const analyzeQuiz = (quizId, answers) => post('analyze', { quizId, answers })
export const generateVisual = (conceptId) => post('visual', { conceptId })
export const generateGame = (conceptId) => post('game', { conceptId })
