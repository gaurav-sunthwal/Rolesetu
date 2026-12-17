import { AI_FILES, aiFileText, textResponse } from '@/content/ai-files';

type Context = { params: Promise<{ file: string }> };

export function generateStaticParams() {
  return AI_FILES.map(({ name }) => ({ file: `${name}.txt` }));
}

/** One topic in plain text for AI assistants. The list of them is /llms.txt. */
export async function GET(_: Request, { params }: Context) {
  const { file: wanted } = await params;
  const file = AI_FILES.find(({ name }) => `${name}.txt` === wanted);
  if (!file) return new Response('Not found', { status: 404 });
  return textResponse(await aiFileText(file), file.page.split('#')[0]);
}
