'use client';

import { useId, useState, type FormEvent } from 'react';

import { Card, button } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import {
  CHANNEL_NAMES,
  useCreateReel,
  type ReelChannel,
  type ReelJob,
  type ReelStatus,
} from '@/lib/marketing';

const field =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900';
const label = 'text-xs font-medium text-zinc-500';

/** Asks the server for a reel: with an idea or without, with a clip or without. */
export function NewReel({
  status,
  onCreated,
}: {
  status: ReelStatus;
  onCreated: (job: ReelJob) => void;
}) {
  const ideaId = useId();
  const fileId = useId();
  const ready = status.channels.filter((c) => c.ready).map((c) => c.name);
  const [mode, setMode] = useState<'new' | 'repost'>('new');
  const [idea, setIdea] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [channels, setChannels] = useState<ReelChannel[]>(
    ready.filter((c) => c !== 'x'), // X costs money per post, so it is opt-in.
  );
  const [autoPost, setAutoPost] = useState(false);
  const [upload, setUpload] = useState<number | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const create = useCreateReel(setUpload);

  const needsFile = mode === 'repost' && !file;
  const canSubmit = channels.length > 0 && !needsFile && !create.isPending && status.ai_ready;

  function pickFile(chosen: File | null) {
    setFileError(null);
    if (chosen && chosen.size > status.max_upload_mb * 1024 * 1024) {
      setFileError(`That video is over ${status.max_upload_mb} MB.`);
      setFile(null);
      return;
    }
    setFile(chosen);
  }

  function toggle(channel: ReelChannel) {
    setChannels((current) =>
      current.includes(channel) ? current.filter((c) => c !== channel) : [...current, channel],
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setUpload(file ? 0 : null);
    create.mutate(
      { mode, idea: idea.trim(), channels, autoPost, file },
      {
        onSuccess: (job) => {
          setIdea('');
          setFile(null);
          setUpload(null);
          onCreated(job);
        },
        onError: () => setUpload(null),
      },
    );
  }

  return (
    <Card className="p-4">
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-2" role="radiogroup" aria-label="What to make">
          {(
            [
              ['new', 'New reel'],
              ['repost', 'Repost my video'],
            ] as const
          ).map(([value, text]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              onClick={() => setMode(value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === value ? 'bg-zinc-900 text-white' : 'bg-white text-zinc-600 ring-1 ring-zinc-200 hover:text-black'}`}
            >
              {text}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <label htmlFor={ideaId} className={label}>
            {mode === 'new' ? 'Idea (optional)' : 'What is the video about?'}
          </label>
          <textarea
            id={ideaId}
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder={
              mode === 'new'
                ? 'e.g. "people applying at 2am" — or leave empty and the AI picks'
                : 'A sentence or two, so the caption fits the video'
            }
            className={field}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={fileId} className={label}>
            {mode === 'new' ? 'Opening clip (optional)' : 'Video (.mp4)'}
          </label>
          <input
            id={fileId}
            type="file"
            accept={mode === 'new' ? 'video/mp4,video/quicktime,video/webm' : 'video/mp4'}
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-1.5 file:text-sm file:font-semibold hover:file:bg-zinc-200"
          />
          <p className="text-xs text-zinc-500">
            {mode === 'new'
              ? 'Its first 3½ seconds open the reel, with its own sound: you on camera works best.'
              : 'Posted as it is, with captions the AI writes. Up to ' +
                `${status.max_upload_mb} MB.`}
          </p>
          {fileError && <p className="text-xs font-semibold text-red-700">{fileError}</p>}
        </div>

        <fieldset className="space-y-1.5">
          <legend className={label}>Post to</legend>
          <div className="flex flex-wrap gap-2">
            {status.channels.map((c) => (
              <label
                key={c.name}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-zinc-200 ${c.ready ? 'cursor-pointer bg-white' : 'bg-zinc-50 text-zinc-400'}`}
              >
                <input
                  type="checkbox"
                  checked={channels.includes(c.name)}
                  disabled={!c.ready}
                  onChange={() => toggle(c.name)}
                />
                {CHANNEL_NAMES[c.name]}
                {!c.ready && <span className="text-xs font-normal">not connected</span>}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={autoPost}
            onChange={(e) => setAutoPost(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            <span className="font-semibold">Post without asking me</span>
            <span className="block text-xs text-zinc-500">
              Off: you watch the video and press Post. On: it goes live as soon as it is made.
            </span>
          </span>
        </label>

        {!status.ai_ready && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
            The server has no Gemini key (LLM_API_KEY_1), so it cannot write reels yet.
          </p>
        )}
        {create.isError && (
          <p role="alert" className="text-sm font-semibold text-red-700">
            {errorMessage(create.error)}
          </p>
        )}
        {upload !== null && (
          <div aria-label="Uploading" className="h-2 overflow-hidden rounded-full bg-zinc-100">
            <div className="bg-accent h-full" style={{ width: `${Math.round(upload * 100)}%` }} />
          </div>
        )}
        <button
          type="submit"
          disabled={!canSubmit}
          className={`${button} w-full bg-zinc-900 py-2 text-white ring-zinc-900 hover:bg-zinc-800`}
        >
          {create.isPending
            ? upload !== null && upload < 1
              ? `Uploading… ${Math.round(upload * 100)}%`
              : 'Starting…'
            : mode === 'new'
              ? 'Make reel ▶'
              : 'Write captions ▶'}
        </button>
      </form>
    </Card>
  );
}
