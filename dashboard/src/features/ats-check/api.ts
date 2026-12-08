import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type AtsCheck = components['schemas']['AtsCheck'];
export type AtsItem = components['schemas']['AtsItem'];
export type AtsSkill = components['schemas']['AtsSkill'];

// The API's limits (backend ats_check.service), checked here first to save a round trip.
export const MAX_PDF_BYTES = 2 * 1024 * 1024;
export const MAX_TEXT_CHARS = 20_000;

export type AtsInput = { file: File } | { text: string };

/** Scores how well a resume reads in an ATS. Nothing is stored. */
export async function runAtsCheck(input: AtsInput): Promise<AtsCheck> {
  const form = new FormData();
  if ('file' in input) form.append('file', input.file);
  else form.append('resume_text', input.text);
  const { data } = await api.post<AtsCheck>('/public/ats-check', form, { timeout: 60_000 });
  return data;
}

/** What a score means. Cut-offs follow the established checkers: 80+ is ready to send. */
export function verdictOf(score: number): string {
  if (score >= 80) return 'Ready to send';
  if (score >= 60) return 'A few fixes away';
  return 'Needs work before you apply';
}
