import type { AtsInput } from '@/features/ats-check/api';

/**
 * The resume chosen on one page and checked on the report page. Kept in memory
 * only (never in storage), so a reload of the report page starts over.
 */
let pending: AtsInput | null = null;

export function setPendingResume(input: AtsInput): void {
  pending = input;
}

export function peekPendingResume(): AtsInput | null {
  return pending;
}

export function clearPendingResume(): void {
  pending = null;
}

/**
 * The checked PDF, kept while its owner signs up from the report, so sign-up
 * saves it as their resume instead of asking for it again. Memory only:
 * shortcut: lost on a full page load; store it in IndexedDB if that turns out common.
 */
let forSignup: File | null = null;

export function keepForSignup(file: File | null): void {
  forSignup = file;
}

export function peekSignupResume(): File | null {
  return forSignup;
}

/** Where the editor opens to fix what the ATS check found. */
export const FIX_ATS_PATH = '/app/resume?fix=ats';
