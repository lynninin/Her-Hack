import { Router } from 'express'
import mockData from '../../src/shared/mockData.json' with { type: 'json' }

const router = Router()

router.post('/extract', (_request, response) => {
  response.json({ concepts: mockData.concepts })
})
router.post('/quiz', (_request, response) => response.json(mockData.diagnosticQuiz))
router.post('/analyze', (_request, response) => response.json(mockData.quizAnalysis))
router.post('/visual', (_request, response) => response.json(mockData.visualSpec))
router.post('/game', (_request, response) => response.json(mockData.gameSpec))

export default router
