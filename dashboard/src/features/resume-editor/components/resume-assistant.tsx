'use client';

import { useMutation } from '@tanstack/react-query';
import {
  ArrowUp,
  Link2,
  CircleAlert,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  type AssistEdit,
  type AssistQuestion,
  askAssistant,
  type ResumeLayout,
} from '@/features/resume-editor/api';
import {
  type AssistUndo,
  changedLinks,
  type Draft,
  toAssistLines,
} from '@/features/resume-editor/draft';
import { UpgradeButton } from '@/features/billing/components/upgrade-button';
import { ApiError, errorMessage } from '@/lib/api/client';
import { newId } from '@/lib/format';
import { cn } from '@/lib/utils';

type Message =
  | { id: string; role: 'user'; text: string }
  | {
      id: string;
      role: 'assistant';
      text: string;
      applied: AssistEdit[];
      // Edits that mention something the user never gave: shown, not made.
      held: AssistEdit[];
      // Facts only the user knows (a number for a bullet), asked line by line.
      questions: AssistQuestion[];
      undo: AssistUndo | null;
      undone: boolean;
    }
  | {
      id: string;
      role: 'error';
      text: string;
      retry: string;
      retryFix: boolean;
      outOfCredits: boolean;
    };

const SUGGESTIONS = [
  'Add my latest project from my profile',
  'Add Docker and Kubernetes to my skills',
  'Make my bullets shorter and stronger',
  'Remove my school education',
];
const HISTORY_TURNS = 12;
export const FIX_ATS_MESSAGE = 'Fix everything the ATS check found';
const MAX_MESSAGE = 1000;

/** The user's answers to the assistant's questions, as their next message. */
function answersMessage(questions: AssistQuestion[], answers: string[]): string {
  const lines = questions.flatMap((question, index) => {
    const answer = answers[index]?.trim();
    const line = question.line.length > 70 ? `${question.line.slice(0, 70)}…` : question.line;
    return answer ? [`- On "${line}": ${answer}`] : [];
  });
  return `Here are the details. Add them to those lines:\n${lines.join('\n')}`.slice(
    0,
    MAX_MESSAGE,
  );
}

export function ResumeAssistant({
  layout,
  draft,
  onApply,
  onUndo,
  onClose,
  fixSignal = 0,
}: {
  layout: ResumeLayout;
  draft: Draft;
  /** Goes up by one each time the user asks to fix what the ATS check found. */
  fixSignal?: number;
  /** Makes the edits in the editor and returns how to take them back. */
  onApply: (edits: AssistEdit[]) => AssistUndo;
  onUndo: (undo: AssistUndo) => void;
  onClose: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const bottom = useRef<HTMLDivElement>(null);
  const ask = useMutation({ mutationFn: askAssistant });

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [messages, ask.isPending]);

  const handledFix = useRef(0);
  useEffect(() => {
    if (fixSignal <= handledFix.current) return;
    handledFix.current = fixSignal;
    send(FIX_ATS_MESSAGE, true);
    // Only a new ask runs it, not every change to the draft send() reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixSignal]);

  function send(text: string, fixAts = false) {
    const message = text.trim();
    if (!message || ask.isPending) return;
    setInput('');
    const history = messages
      .filter((item) => item.role !== 'error')
      .slice(-HISTORY_TURNS)
      .map((item) => ({ role: item.role as 'user' | 'assistant', text: item.text }));
    setMessages((previous) => [
      ...previous.filter((item) => item.role !== 'error'),
      { id: newId(), role: 'user', text: message },
    ]);
    ask.mutate(
      {
        resume_id: layout.resume_id,
        message,
        history,
        lines: toAssistLines(draft),
        skills: draft.skills,
        links: changedLinks(layout, draft),
        fix_ats: fixAts,
      },
      {
        onSuccess: (reply) => {
          const applied = reply.edits.filter((edit) => edit.unsupported.length === 0);
          const held = reply.edits.filter((edit) => edit.unsupported.length > 0);
          const undo = applied.length > 0 ? onApply(applied) : null;
          setMessages((previous) => [
            ...previous,
            {
              id: newId(),
              role: 'assistant',
              text: reply.reply,
              applied,
              held,
              questions: reply.questions ?? [],
              undo,
              undone: false,
            },
          ]);
        },
        onError: (error) =>
          setMessages((previous) => [
            ...previous,
            {
              id: newId(),
              role: 'error',
              text: errorMessage(error),
              retry: message,
              retryFix: fixAts,
              outOfCredits: error instanceof ApiError && error.status === 402,
            },
          ]),
      },
    );
  }

  function undo(id: string) {
    const message = messages.find((item) => item.id === id);
    if (message?.role !== 'assistant' || !message.undo) return;
    onUndo(message.undo);
    setMessages((previous) =>
      previous.map((item) => (item.id === id ? { ...item, undone: true } : item)),
    );
  }

  function addAnyway(id: string, edit: AssistEdit) {
    onApply([edit]);
    setMessages((previous) =>
      previous.map((item) =>
        item.id === id && item.role === 'assistant'
          ? { ...item, held: item.held.filter((other) => other !== edit) }
          : item,
      ),
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-3 border-b px-4 py-3">
        <span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-full">
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Resume assistant</p>
          <p className="text-muted-foreground text-xs">
            Edits your resume from your words and profile. Nothing is saved until you press Save.
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close assistant" onClick={onClose}>
          <X />
        </Button>
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div className="flex flex-col gap-2">
            <p className="text-muted-foreground text-sm">Try one of these, or type your own:</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => send(suggestion)}
                  className="bg-secondary hover:bg-secondary/70 focus-visible:ring-ring/50 rounded-full px-3 py-1.5 text-left text-xs font-medium outline-none focus-visible:ring-3"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.map((message) =>
          message.role === 'user' ? (
            <p
              key={message.id}
              className="bg-primary text-primary-foreground max-w-[85%] self-end rounded-lg rounded-br-md px-3.5 py-2 text-sm"
            >
              {message.text}
            </p>
          ) : message.role === 'error' ? (
            <div
              key={message.id}
              role="alert"
              className="bg-destructive/5 text-destructive flex max-w-[90%] flex-col gap-2 rounded-lg rounded-bl-md px-3.5 py-2 text-sm"
            >
              <span className="flex items-start gap-2">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                <span>{message.text}</span>
              </span>
              {message.outOfCredits ? (
                <UpgradeButton size="sm" className="self-start" />
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="self-start"
                  onClick={() => send(message.retry, message.retryFix)}
                >
                  Try again
                </Button>
              )}
            </div>
          ) : (
            <AssistantMessage
              key={message.id}
              text={message.text}
              applied={message.applied}
              held={message.held}
              questions={message.questions}
              busy={ask.isPending}
              onAnswer={(answers) => send(answersMessage(message.questions, answers))}
              undone={message.undone}
              canUndo={!!message.undo && !message.undone}
              onUndo={() => undo(message.id)}
              onAddAnyway={(edit) => addAnyway(message.id, edit)}
            />
          ),
        )}

        {ask.isPending ? (
          <p
            className="text-muted-foreground flex items-center gap-2 self-start text-sm"
            aria-live="polite"
          >
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
            Working on your resume…
          </p>
        ) : null}
        <div ref={bottom} />
      </div>

      <form
        className="flex items-end gap-2 border-t p-3"
        onSubmit={(event) => {
          event.preventDefault();
          send(input);
        }}
      >
        <textarea
          aria-label="Message the resume assistant"
          rows={1}
          maxLength={1000}
          value={input}
          placeholder="e.g. Add my Rolesetu project"
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send(input);
            }
          }}
          className="border-input focus-visible:border-ring focus-visible:ring-ring/50 field-sizing-content max-h-32 min-h-10 flex-1 resize-none rounded-lg border bg-transparent px-3.5 py-2 text-sm outline-none focus-visible:ring-3"
        />
        <Button
          type="submit"
          size="icon"
          aria-label="Send"
          disabled={!input.trim() || ask.isPending}
        >
          <ArrowUp />
        </Button>
      </form>
    </div>
  );
}

const KIND = {
  change: { icon: Pencil, label: 'Changed' },
  remove: { icon: Minus, label: 'Removed' },
  add_below: { icon: Plus, label: 'Added' },
  add_skill: { icon: Plus, label: 'Skill' },
  set_link: { icon: Link2, label: 'Link' },
} as const;

function EditRow({ edit }: { edit: AssistEdit }) {
  const { icon: Icon, label } = KIND[edit.kind];
  return (
    <span className="flex items-start gap-2">
      <Icon className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
      <span className="min-w-0">
        <span className="text-muted-foreground">
          {label}
          {edit.section ? ` in ${edit.section}` : ''}:{' '}
        </span>
        {edit.kind === 'remove' ? (
          <span className="line-through">{edit.before}</span>
        ) : (
          <span className="font-medium">{edit.text}</span>
        )}
      </span>
    </span>
  );
}

function AssistantMessage({
  text,
  applied,
  held,
  questions,
  busy,
  onAnswer,
  undone,
  canUndo,
  onUndo,
  onAddAnyway,
}: {
  text: string;
  applied: AssistEdit[];
  held: AssistEdit[];
  questions: AssistQuestion[];
  busy: boolean;
  onAnswer: (answers: string[]) => void;
  undone: boolean;
  canUndo: boolean;
  onUndo: () => void;
  onAddAnyway: (edit: AssistEdit) => void;
}) {
  return (
    <div className="bg-secondary flex max-w-[92%] flex-col gap-2 self-start rounded-lg rounded-bl-md px-3.5 py-2.5 text-sm">
      <p>{text}</p>
      {applied.length > 0 ? (
        <ul className={cn('flex flex-col gap-1 text-xs', undone && 'opacity-50')}>
          {applied.map((edit, index) => (
            <li key={index}>
              <EditRow edit={edit} />
            </li>
          ))}
        </ul>
      ) : null}
      {held.length > 0 ? (
        <ul className="flex flex-col gap-2 text-xs">
          {held.map((edit, index) => (
            <li key={index} className="bg-background flex flex-col gap-1.5 rounded-xl p-2">
              <EditRow edit={edit} />
              <span className="text-muted-foreground flex items-start gap-1.5">
                <CircleAlert className="text-warning mt-px size-3.5 shrink-0" />
                Not added yet: it mentions {edit.unsupported.join(', ')}, which is not in your
                resume, profile or messages. Add it only if it is true.
              </span>
              <Button
                size="xs"
                variant="outline"
                className="self-start"
                onClick={() => onAddAnyway(edit)}
              >
                It is true, add it
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {questions.length > 0 ? (
        <Questions questions={questions} busy={busy} onAnswer={onAnswer} />
      ) : null}
      {applied.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {undone ? (
            <span className="text-muted-foreground text-xs">Undone.</span>
          ) : (
            <>
              <Button size="xs" variant="outline" disabled={!canUndo} onClick={onUndo}>
                <Undo2 />
                Undo
              </Button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

/**
 * What only the user knows, asked line by line. Their answers go back to the
 * assistant as a message, so the numbers are theirs and are not held back.
 */
function Questions({
  questions,
  busy,
  onAnswer,
}: {
  questions: AssistQuestion[];
  busy: boolean;
  onAnswer: (answers: string[]) => void;
}) {
  const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ''));
  const [sent, setSent] = useState(false);
  const filled = answers.some((answer) => answer.trim());

  if (sent) return <p className="text-muted-foreground text-xs">Answers sent.</p>;

  return (
    <form
      className="bg-background flex flex-col gap-3 rounded-xl p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!filled || busy) return;
        setSent(true);
        onAnswer(answers);
      }}
    >
      <p className="text-xs font-medium">A few numbers would make these lines stronger</p>
      {questions.map((question, index) => (
        <label key={question.line_id} className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground line-clamp-2">“{question.line}”</span>
          <span>{question.question}</span>
          <input
            value={answers[index] ?? ''}
            maxLength={120}
            placeholder="Leave blank to skip"
            onChange={(event) =>
              setAnswers((previous) =>
                previous.map((answer, other) => (other === index ? event.target.value : answer)),
              )
            }
            className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-8 rounded-lg border bg-transparent px-2.5 text-sm outline-none focus-visible:ring-3"
          />
        </label>
      ))}
      <Button size="xs" type="submit" className="self-start" disabled={!filled || busy}>
        Add to my resume
      </Button>
    </form>
  );
}

/**
 * A round button in the corner that opens the assistant in a floating window.
 * The window stays mounted when closed, so the conversation is kept.
 */
export function AssistantLauncher(props: Omit<Parameters<typeof ResumeAssistant>[0], 'onClose'>) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const fixSignal = props.fixSignal ?? 0;
  const [shownFix, setShownFix] = useState(fixSignal);
  // A fix asked for from outside opens the window, to show it working.
  if (fixSignal !== shownFix) {
    setShownFix(fixSignal);
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  return (
    <>
      <div
        role="dialog"
        aria-label="Resume assistant"
        aria-hidden={!open}
        inert={!open}
        className={cn(
          'bg-popover text-popover-foreground fixed z-40 flex flex-col overflow-hidden rounded-lg border shadow-2xl',
          'inset-x-3 top-20 bottom-24 sm:inset-x-auto sm:top-auto sm:right-6 sm:bottom-24 sm:h-[min(600px,calc(100svh-9rem))] sm:w-[400px]',
          'origin-bottom-right motion-safe:transition-[opacity,transform] motion-safe:duration-200',
          open ? 'opacity-100' : 'pointer-events-none translate-y-2 scale-95 opacity-0',
        )}
      >
        <ResumeAssistant {...props} onClose={() => setOpen(false)} />
      </div>
      <button
        ref={button}
        type="button"
        aria-label={open ? 'Close resume assistant' : 'Ask AI to edit your resume'}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(
          'focus-visible:ring-ring/50 fixed right-4 bottom-4 z-40 flex h-14 items-center gap-2 rounded-full px-5 font-medium shadow-lg outline-none focus-visible:ring-4 sm:right-6 sm:bottom-6',
          'motion-safe:transition-colors',
          open
            ? 'bg-foreground text-background'
            : 'bg-primary text-primary-foreground hover:bg-primary/90',
        )}
      >
        {open ? <X className="size-5" /> : <Sparkles className="size-5" />}
        <span className={cn('text-sm', open && 'sr-only')}>Ask AI</span>
      </button>
    </>
  );
}
