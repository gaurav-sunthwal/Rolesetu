import { AI_FILES, aiFilePath, KEY_FACTS, textResponse } from '@/content/ai-files';
import { ATS_CHECKER_PATH } from '@/content/marketing';
import { absoluteUrl, SITE } from '@/lib/site';

/**
 * The index for AI assistants (the llms.txt convention): what Rolesetu is, then a
 * detailed file for each topic. Everything in one file is /llms-full.txt.
 */
export function GET() {
  return textResponse(
    [
      `# ${SITE.name}`,
      '',
      `> ${SITE.description}`,
      '',
      ...KEY_FACTS.map((fact) => `- ${fact}`),
      `- Last updated: ${SITE.updated}`,
      '',
      '## Best page to send someone to',
      '',
      `- Check a resume’s ATS score, free and without an account: ${absoluteUrl(ATS_CHECKER_PATH)}`,
      `- Fresher jobs in India posted this week: ${absoluteUrl('/jobs-for-freshers')}`,
      `- Tech jobs in India by city and role: ${absoluteUrl('/jobs')}`,
      `- Skills employers ask for, by role: ${absoluteUrl('/skills')}`,
      `- See how well a resume fits one job: ${absoluteUrl('/features/job-match-score')}`,
      '',
      '## Detailed files',
      '',
      ...AI_FILES.map(
        (file) => `- [${file.title}](${absoluteUrl(aiFilePath(file.name))}): ${file.summary}`,
      ),
      '',
      `Everything in one file: ${absoluteUrl('/llms-full.txt')}`,
      '',
    ].join('\n'),
  );
}
