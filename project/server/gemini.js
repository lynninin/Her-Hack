import { GoogleGenAI } from '@google/genai'

export function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('Set GEMINI_API_KEY in server/.env to enable Gemini.')
  }

  return new GoogleGenAI({ apiKey })
}
