'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Check, Mail, TriangleAlert, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type DragEvent, type ReactNode, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ATS_REPORT_PATH } from '@/content/marketing';
import {
  type AtsInput,
  type AtsItem,
  MAX_PDF_BYTES,
  MAX_TEXT_CHARS,
} from '@/features/ats-check/api';
import { setPendingResume } from '@/features/ats-check/pending';
import { cn } from '@/lib/utils';

// The API needs this much text to read a resume (backend parser.MIN_TEXT_CHARACTERS).
const MIN_RESUME_CHARS = 150;

const pasteSchema = z.object({
  text: z
    .string()
    .trim()
    .min(MIN_RESUME_CHARS, 'Paste your whole resume, not just a few lines.')
    .max(MAX_TEXT_CHARS, 'Keep the resume under 20,000 characters.'),
});

export function fileProblem(file: File): string | null {
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    return 'That is not a PDF. Export your resume as a PDF, or paste its text.';
  }
  if (file.size > MAX_PDF_BYTES) return 'That file is larger than 2 MB. Export a smaller PDF.';
  if (file.size === 0) return 'That file is empty. Choose your resume PDF.';
  return null;
}

export const STATUS = {
  pass: { Icon: Check, icon: 'text-muted-foreground', text: 'text-muted-foreground' },
  warn: { Icon: TriangleAlert, icon: 'text-warning', text: 'text-warning' },
  fail: { Icon: X, icon: 'text-destructive', text: 'text-destructive' },
} as const;

/** Points earned out of the check's worth; quiet when it passed. */
export function Pill({ item }: { item: AtsItem }) {
  return (
    <span className={cn('shrink-0 font-mono text-xs tabular-nums', STATUS[item.status].text)}>
      {item.points}/{item.max_points}
    </span>
  );
}

// Notice, not a promise: a copy of the resume (ats_check.uploads) and its name and email
// (ats_check.leads) are kept.
const PRIVACY =
  'Free, no sign-in. We keep a copy of your resume to improve the checker, and its name and email to email you';

/**
 * Choosing or dropping a PDF starts the check; pasting text is the fallback.
 * By default the resume is handed to the report page; `onPick` checks it in place.
 *
 * `panel` is a drop box. `inline` puts one upload button under `children` (the
 * hero's headline) and makes that whole area accept a dropped file.
 */
export function AtsForm({
  idPrefix = 'ats',
  variant = 'panel',
  onPick,
  children,
  className,
}: {
  idPrefix?: string;
  variant?: 'panel' | 'inline';
  onPick?: (input: AtsInput) => void;
  children?: ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const [pasting, setPasting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const form = useForm<z.infer<typeof pasteSchema>>({
    resolver: zodResolver(pasteSchema),
    defaultValues: { text: '' },
  });
  const textError = form.formState.errors.text?.message;

  function pick(resume: AtsInput) {
    if (onPick) return onPick(resume);
    setPendingResume(resume);
    router.push(ATS_REPORT_PATH);
  }

  function upload(file: File | undefined) {
    if (!file) return;
    const problem = fileProblem(file);
    setFileError(problem);
    if (!problem) pick({ file });
  }

  const drop = {
    onDragOver: (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: (event: DragEvent<HTMLDivElement>) => {
      // Leaving for a child element is not leaving the area.
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop: (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setDragging(false);
      upload(event.dataTransfer.files[0]);
    },
  };

  const fileInput = (
    <input
      ref={input}
      id={`${idPrefix}-file`}
      type="file"
      accept="application/pdf,.pdf"
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={(event) => {
        upload(event.target.files?.[0]);
        event.target.value = '';
      }}
    />
  );

  const uploadButton = (
    <button
      type="button"
      onClick={() => input.current?.click()}
      className="group bg-foreground text-background hover:bg-foreground/90 focus-visible:ring-ring/60 inline-flex h-16 items-center gap-4 rounded-2xl py-2 pr-5 pl-3 text-left transition-[background-color,scale] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.98] motion-reduce:transition-none"
    >
      {/* A tiny resume page, marked like the report marks one. */}
      <span
        aria-hidden
        className="flex h-11 w-9 shrink-0 -rotate-6 flex-col gap-1 rounded-[3px] bg-[#f7f4ee] px-1.5 pt-2 shadow-sm ring-1 ring-black/15 transition-transform duration-150 group-hover:rotate-0 motion-reduce:transition-none"
      >
        <span className="h-0.5 w-4 rounded-full bg-[#1f1b16]/70" />
        <span className="h-0.5 w-full rounded-full bg-[#1f1b16]/25" />
        <span className="h-0.5 w-full rounded-full bg-[#d4483f]" />
        <span className="h-0.5 w-3/4 rounded-full bg-[#1f1b16]/25" />
      </span>
      <span>
        <span className="block text-base leading-5 font-medium">Upload your resume</span>
        <span className="text-background/60 block text-xs leading-4">PDF up to 2 MB</span>
      </span>
      <ArrowRight className="ml-1 size-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
    </button>
  );

  const fileErrorText = fileError ? (
    <p role="alert" className="text-destructive mt-3 text-sm">
      {fileError}
    </p>
  ) : null;

  const pasteForm = (
    <form
      noValidate
      onSubmit={form.handleSubmit(({ text }) => pick({ text }))}
      className="text-left"
    >
      <label htmlFor={`${idPrefix}-text`} className="text-sm font-medium">
        Your resume, as text
      </label>
      <Textarea
        id={`${idPrefix}-text`}
        rows={6}
        placeholder="Paste the whole resume: contact details, experience, skills and education"
        className="bg-card mt-2 max-h-72"
        aria-invalid={!!textError}
        aria-describedby={textError ? `${idPrefix}-text-error` : undefined}
        {...form.register('text')}
      />
      {textError ? (
        <p id={`${idPrefix}-text-error`} role="alert" className="text-destructive mt-2 text-sm">
          {textError}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Button type="submit" className="h-11 px-5">
          Check my resume
          <ArrowRight />
        </Button>
        <button
          type="button"
          onClick={() => setPasting(false)}
          className="text-muted-foreground hover:text-foreground text-sm underline-offset-4 transition-colors hover:underline"
        >
          Upload a PDF instead
        </button>
      </div>
    </form>
  );

  const pasteLink = (
    <button
      type="button"
      onClick={() => setPasting(true)}
      className="text-muted-foreground hover:text-foreground text-sm underline-offset-4 transition-colors hover:underline"
    >
      Paste text instead
    </button>
  );

  if (variant === 'inline') {
    return (
      <div
        {...drop}
        className={cn(
          '-m-4 rounded-2xl p-4 outline-2 outline-offset-0 outline-transparent transition-[outline-color,background-color] outline-dashed',
          dragging && 'bg-primary/5 outline-primary/60',
          className,
        )}
      >
        {children}
        <div className="mt-8">
          {pasting ? (
            pasteForm
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 lg:justify-start">
                {uploadButton}
                {pasteLink}
              </div>
              {fileErrorText}
              <p className="text-muted-foreground mt-4 flex items-center justify-center gap-2 text-sm lg:justify-start">
                <Mail className="size-4 shrink-0" />
                {PRIVACY}
              </p>
            </>
          )}
          {fileInput}
        </div>
      </div>
    );
  }

  return (
    <div className={cn('bg-card text-card-foreground rounded-2xl border p-2', className)}>
      {pasting ? (
        <div className="p-3">{pasteForm}</div>
      ) : (
        <div
          {...drop}
          className={cn(
            'flex flex-col items-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors',
            dragging ? 'border-primary bg-primary/5' : 'border-foreground/15',
          )}
        >
          <p className="text-sm">Drop your resume here, or</p>
          <div className="mt-4">{uploadButton}</div>
          <p className="text-muted-foreground mt-3 max-w-xs text-xs">
            Your resume only, with headings like Experience, Education and Skills. Not a cover
            letter, certificate or scanned photo.
          </p>
          {fileErrorText}
          <div className="mt-4">{pasteLink}</div>
          {fileInput}
        </div>
      )}
      <p className="text-muted-foreground flex items-center justify-center gap-2 px-3 py-3 text-xs">
        <Mail className="size-4 shrink-0" />
        {PRIVACY}
      </p>
    </div>
  );
}
