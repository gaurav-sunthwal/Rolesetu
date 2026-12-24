'use client';

import { useState } from 'react';

import { field, primaryButton } from '@/components/ui';
import type { EmailCompose, EmailKind } from '@/lib/types';

/**
 * Subject and message, prefilled with the suggested email. {first_name} is
 * replaced for each person. What the server adds after the message depends on
 * `kind`: the extension's store link and the sign-off, or only the sign-off.
 */
export function EmailComposer({
  initial,
  kind,
  placeholder,
  sending,
  sendLabel,
  onSend,
}: {
  initial: Pick<EmailCompose, 'subject' | 'message'>;
  kind: EmailKind;
  placeholder: string;
  sending: boolean;
  sendLabel: string;
  onSend: (email: EmailCompose) => void;
}) {
  const [subject, setSubject] = useState(initial.subject);
  const [message, setMessage] = useState(initial.message);
  const ready = subject.trim().length > 0 && message.trim().length > 0;

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onSend({ subject: subject.trim(), message: message.trim(), kind });
      }}
    >
      <label className="block">
        <span className="text-ink-3 text-xs font-medium">Subject</span>
        <input
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          maxLength={200}
          className={`${field} mt-1 w-full`}
        />
      </label>
      <label className="block">
        <span className="text-ink-3 text-xs font-medium">Message</span>
        <textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={5000}
          rows={9}
          className={`${field} mt-1 h-auto! py-2 leading-relaxed`}
        />
      </label>
      <p className="text-ink-3 text-xs">
        <code className="bg-raised rounded px-1">{placeholder}</code> becomes each person&apos;s
        first name. It goes as plain text from Gaurav Sunthwal.{' '}
        {kind === 'extension_nudge'
          ? 'The Chrome Web Store link, how to connect the extension and your sign-off are added below your message.'
          : 'Your sign-off is added below your message.'}
      </p>
      <button disabled={!ready || sending} className={primaryButton}>
        {sending ? 'Sending…' : sendLabel}
      </button>
    </form>
  );
}
