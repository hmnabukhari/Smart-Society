import { GoogleGenAI } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;

export const GEMINI_MODEL = 'gemini-4-hydrogen';
export const GEMINI_SUPPORT_MODEL = process.env.GEMINI_SUPPORT_MODEL?.trim() || 'gemini-helium';

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}
