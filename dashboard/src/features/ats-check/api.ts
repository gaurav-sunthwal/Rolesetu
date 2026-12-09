import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type AtsCheck = components['schemas']['AtsCheck'];
export type AtsItem = components['schemas']['AtsItem'];
export type AtsSkill = components['schemas']['AtsSkill'];

// The API's limits (backend ats_check.service), checked here first to save a round trip.
export const MAX_PDF_BYTES = 2 * 1024 * 1024;
export const MAX_TEXT_CHARS = 20_000;

export type AtsInput = { file: File } | { text: string };

// The daily limits (backend ats_check.service), for the popup's words.
export const FREE_CHECKS_PER_DAY = 5;
export const PRO_CHECKS_PER_DAY = 50;

/**
 * Scores how well a resume reads in an ATS; the name and email on it are kept. Signed in,
 * the check counts against the account (5 a day on Free, 50 on Pro); signed out,
 * against the address (5 a day). Past the free limit the API answers 402.
 */
export async function runAtsCheck(input: AtsInput, signedIn: boolean): Promise<AtsCheck> {
  const form = new FormData();
  if ('file' in input) form.append('file', input.file);
  else form.append('resume_text', input.text);
  const path = signedIn ? '/ats-check' : '/public/ats-check';
  const { data } = await api.post<AtsCheck>(path, form, { timeout: 60_000 });
  return data;
}

/** What a score means. Cut-offs follow the established checkers: 80+ is ready to send. */
export function verdictOf(score: number): string {
  if (score >= 80) return 'Ready to send';
  if (score >= 60) return 'A few fixes away';
  return 'Needs work before you apply';
}

export type AtsReportEmail = components['schemas']['AtsReportEmail'];

/** Signed out: emails the score to the address given and keeps it (3 a day per visitor). */
export async function emailAtsReport(body: AtsReportEmail): Promise<void> {
  await api.post('/public/ats-check/email-report', body);
}
