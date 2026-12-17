import { AI_FILES, aiFileText, textResponse } from '@/content/ai-files';

/** Every topic file in one, for an assistant that reads a single address. */
export async function GET() {
  return textResponse((await Promise.all(AI_FILES.map(aiFileText))).join('\n---\n\n'));
}
