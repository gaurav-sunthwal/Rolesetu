import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { ApiError } from '@/lib/api';
import { firebaseAuth } from '@/lib/firebase';

/**
 * The reel server (marketing/, `uv run marketing serve`) is a separate service
 * from the Rolesetu API. It checks the same Firebase sign-in and ADMIN_EMAILS
 * on every request, so nothing here is trusted for that either.
 */
const configured = process.env.NEXT_PUBLIC_MARKETING_URL?.replace(/\/$/, '') ?? '';
export const MARKETING_URL =
  configured ||
  (typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'http://127.0.0.1:8770'
    : '');

export const CHANNEL_NAMES = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
  x: 'X',
} as const;
export type ReelChannel = keyof typeof CHANNEL_NAMES;

const channelSchema = z.enum(['instagram', 'facebook', 'youtube', 'x']);
const stepSchema = z.object({
  key: z.string(),
  label: z.string(),
  state: z.enum(['pending', 'active', 'done', 'failed', 'skipped']),
  detail: z.string(),
  progress: z.number().nullable(),
  started_at: z.string().nullable(),
  ended_at: z.string().nullable(),
});
const jobSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  mode: z.enum(['new', 'repost']),
  idea: z.string(),
  upload: z.string().nullable(),
  channels: z.array(channelSchema),
  auto_post: z.boolean(),
  status: z.enum([
    'queued',
    'working',
    'review',
    'approved',
    'posting',
    'done',
    'failed',
    'cancelled',
  ]),
  attempt: z.number(),
  steps: z.array(stepSchema),
  angle: z.string(),
  script_summary: z.array(z.string()),
  caption: z.string(),
  x_post: z.string(),
  youtube_title: z.string(),
  youtube_description: z.string(),
  results: z.record(
    z.string(),
    z.object({ url: z.string().nullable(), error: z.string().nullable() }),
  ),
  error: z.string().nullable(),
  video_url: z.string().nullable(),
});
const pageSchema = z.object({ items: z.array(jobSchema), next: z.string().nullable() });
const statusSchema = z.object({
  ai_ready: z.boolean(),
  studio_ready: z.boolean(),
  channels: z.array(z.object({ name: channelSchema, ready: z.boolean() })),
  max_upload_mb: z.number(),
});

export type ReelJob = z.infer<typeof jobSchema>;
export type ReelStep = z.infer<typeof stepSchema>;
export type ReelStatus = z.infer<typeof statusSchema>;

/** Jobs that are still moving on their own, so the page keeps checking on them. */
export const isMoving = (job: ReelJob) =>
  ['queued', 'working', 'approved', 'posting'].includes(job.status);

const detailSchema = z.object({ detail: z.string() });

function messageFor(status: number, body: unknown): string {
  const parsed = detailSchema.safeParse(body);
  if (parsed.success) return parsed.data.detail;
  if (status === 403) return 'This account is not an admin.';
  return 'The reel server could not do that. Try again.';
}

async function token(): Promise<string> {
  await firebaseAuth.authStateReady();
  const value = await firebaseAuth.currentUser?.getIdToken();
  if (!value) throw new ApiError('Sign in again.', 401);
  return value;
}

async function call<T>(
  schema: z.ZodType<T>,
  path: string,
  init: { method?: 'GET' | 'POST'; json?: unknown } = {},
): Promise<T> {
  if (!MARKETING_URL) throw new ApiError('The reel server address is not set.', null);
  let response: Response;
  try {
    response = await fetch(`${MARKETING_URL}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${await token()}`,
        ...(init.json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ApiError(
      'Could not reach the reel server. Is it running? (uv run marketing serve)',
      null,
    );
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(messageFor(response.status, body), response.status);
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiError('The reel server sent something unexpected.', null);
  return parsed.data;
}

/** The video's address; links are signed by the server and last two hours. */
export const videoSrc = (job: ReelJob) =>
  job.video_url ? `${MARKETING_URL}${job.video_url}` : null;

const KEY = ['marketing'] as const;

export function useReelStatus() {
  return useQuery({
    queryKey: [...KEY, 'status'],
    queryFn: () => call(statusSchema, '/api/studio/status'),
    enabled: Boolean(MARKETING_URL),
    retry: false,
    staleTime: 60_000,
  });
}

export function useReelJobs() {
  return useInfiniteQuery({
    queryKey: [...KEY, 'jobs'],
    queryFn: ({ pageParam }) =>
      call(
        pageSchema,
        `/api/studio/jobs${pageParam ? `?before=${encodeURIComponent(pageParam)}` : ''}`,
      ),
    initialPageParam: '',
    getNextPageParam: (last) => last.next ?? undefined,
    enabled: Boolean(MARKETING_URL),
    retry: false,
    // Live while anything is being made; calm otherwise.
    refetchInterval: (query) =>
      query.state.data?.pages.some((page) => page.items.some(isMoving)) ? 1500 : 15_000,
  });
}

export type NewReel = {
  mode: 'new' | 'repost';
  idea: string;
  channels: ReelChannel[];
  autoPost: boolean;
  file: File | null;
};

/** Starts a reel. Uses XMLHttpRequest so a large upload can show its progress. */
async function createReel(input: NewReel, onUpload: (share: number) => void): Promise<ReelJob> {
  const form = new FormData();
  form.set('mode', input.mode);
  form.set('idea', input.idea);
  form.set('channels', input.channels.join(','));
  form.set('auto_post', String(input.autoPost));
  if (input.file) form.set('file', input.file);
  const bearer = await token();
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `${MARKETING_URL}/api/studio/jobs`);
    request.setRequestHeader('Authorization', `Bearer ${bearer}`);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onUpload(event.loaded / event.total);
    };
    request.onerror = () =>
      reject(new ApiError('Could not reach the reel server. Check your connection.', null));
    request.onload = () => {
      let body: unknown = null;
      try {
        body = JSON.parse(request.responseText);
      } catch {
        // Not JSON: handled below.
      }
      if (request.status < 200 || request.status >= 300) {
        reject(new ApiError(messageFor(request.status, body), request.status));
        return;
      }
      const parsed = jobSchema.safeParse(body);
      if (parsed.success) resolve(parsed.data);
      else reject(new ApiError('The reel server sent something unexpected.', null));
    };
    request.send(form);
  });
}

export function useCreateReel(onUpload: (share: number) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: NewReel) => createReel(input, onUpload),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'jobs'] }),
  });
}

export type ApproveEdits = {
  caption?: string;
  youtube_title?: string;
  youtube_description?: string;
  x_post?: string;
};

export function useReelAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
      edits,
    }: {
      id: string;
      action: 'approve' | 'redo' | 'cancel';
      edits?: ApproveEdits;
    }) =>
      call(jobSchema, `/api/studio/jobs/${id}/${action}`, {
        method: 'POST',
        json: action === 'approve' ? (edits ?? {}) : undefined,
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'jobs'] }),
  });
}
