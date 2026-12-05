'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  captureSource,
  forgetSource,
  rememberedSource,
  type SignupSource,
} from '@/features/signup-source/source';
import { api, ApiError, errorMessage } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useAuth } from '@/lib/auth-context';

type Me = components['schemas']['UserRead'];
type HeardAbout = NonNullable<SignupSource['heard_about']>;

const meKey = ['users', 'me'] as const;
// Matches the API: only a new account is asked, and only one is recorded.
const ASK_WITHIN_MS = 14 * 24 * 60 * 60 * 1000;

const CHOICES: { value: HeardAbout; label: string }[] = [
  { value: 'reddit', label: 'Reddit' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'product_hunt', label: 'Product Hunt' },
  { value: 'google', label: 'Google search' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'chrome_web_store', label: 'Chrome Web Store' },
  { value: 'friend', label: 'A friend' },
  { value: 'other', label: 'Other' },
];

const sendSource = (source: SignupSource) => api.post('/users/me/signup-source', source);

/** Remembers the first UTM-tagged or referred visit, on whatever page someone lands. */
export function SourceCapture() {
  useEffect(captureSource, []);
  return null;
}

/** Once signed in, sends where this browser first came from (once). */
export function SourceRecorder() {
  const { user } = useAuth();
  const tried = useRef(false);

  useEffect(() => {
    if (!user || tried.current) return;
    const source = rememberedSource();
    if (!source) return;
    tried.current = true;
    sendSource(source).then(forgetSource, (error: unknown) => {
      // Refused for good: drop it. A network failure keeps it for the next visit.
      if (error instanceof ApiError && error.status !== null && error.status < 500) forgetSource();
    });
  }, [user]);

  return null;
}

/** "Where did you hear about us?", asked once of a new account, out of the way. */
export function HeardAboutCard() {
  const { user } = useAuth();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [choice, setChoice] = useState<HeardAbout | null>(null);
  const [detail, setDetail] = useState('');
  const [hidden, setHidden] = useState(false);
  const me = useQuery({
    queryKey: meKey,
    queryFn: async () => {
      const { data } = await api.get<Me>('/users/me');
      return {
        ask: data.heard_about === null && Date.now() - Date.parse(data.created_at) < ASK_WITHIN_MS,
      };
    },
    enabled: user !== null,
    staleTime: Infinity,
  });
  const answer = useMutation({
    mutationFn: (heard: HeardAbout) =>
      sendSource({
        heard_about: heard,
        heard_about_detail: heard === 'other' ? detail.trim() || null : null,
      }),
    onSuccess: (_, heard) => {
      setHidden(true);
      if (heard !== 'skipped') toast.success('Thanks! That helps us reach more people like you.');
      void queryClient.invalidateQueries({ queryKey: meKey });
    },
    onError: (error) => toast.error(`Your answer was not saved: ${errorMessage(error)}`),
  });

  // Not during the first-run setup: one thing at a time.
  if (hidden || !me.data?.ask || pathname === '/app/welcome') return null;

  return (
    <section
      aria-labelledby="heard-about-title"
      className="bg-card fixed inset-x-4 bottom-4 z-40 rounded-2xl border p-4 shadow-xl shadow-black/10 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id="heard-about-title" className="text-sm font-medium">
          Where did you hear about Rolesetu?
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Skip this question"
          disabled={answer.isPending}
          onClick={() => answer.mutate('skipped')}
        >
          <X />
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Choose one">
        {CHOICES.map(({ value, label }) => (
          <Button
            key={value}
            size="sm"
            variant={choice === value ? 'default' : 'outline'}
            aria-pressed={choice === value}
            onClick={() => setChoice(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      {choice === 'other' ? (
        <Input
          className="mt-3"
          aria-label="Where did you hear about us?"
          placeholder="A podcast, a newsletter…"
          maxLength={120}
          value={detail}
          onChange={(event) => setDetail(event.target.value)}
        />
      ) : null}
      <Button
        className="mt-3 w-full"
        disabled={choice === null || answer.isPending}
        onClick={() => choice && answer.mutate(choice)}
      >
        {answer.isPending ? 'Saving…' : 'Send'}
      </Button>
    </section>
  );
}
