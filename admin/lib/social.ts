import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { api, ApiError } from '@/lib/api';
import type {
  ConnectUrl,
  ImageUploaded,
  SocialOverview,
  SocialPlatform,
  SocialPost,
  SocialPostPage,
  SocialPostWrite,
  ReelStats,
  SocialDashboard,
  SocialProvider,
  VideoUploaded,
  VideoUploadUrl,
} from '@/lib/types';

const KEY = ['admin', 'social'] as const;

export const PLATFORM_NAMES: Record<SocialPlatform, string> = {
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  instagram: 'Instagram',
  youtube: 'YouTube',
};

// The same limits the API checks, so the counter can warn while typing.
export const TEXT_LIMITS: Record<SocialPlatform, number> = {
  linkedin: 3000,
  facebook: 60000,
  instagram: 2200,
  youtube: 5000,
};
export const YOUTUBE_TITLE_LIMIT = 100;
// The API refuses larger reels (SOCIAL_VIDEO_MAX_MB).
export const MAX_VIDEO_MB = 100;

export type PostView = 'queue' | 'posted' | 'all';

export function useSocialOverview() {
  return useQuery({
    queryKey: [...KEY, 'overview'],
    queryFn: () => api<SocialOverview>('/admin/social'),
  });
}

export function useSocialPosts(view: PostView) {
  return useInfiniteQuery({
    queryKey: [...KEY, 'posts', view],
    queryFn: ({ pageParam }) =>
      api<SocialPostPage>('/admin/social/posts', {
        // The queue and the reel table are read whole (they sort and filter on the page);
        // posted pages load on demand.
        params: { cursor: pageParam, view, limit: view === 'posted' ? '25' : '100' },
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    // Scheduled posts change on the server as they go out; keep the list current.
    refetchInterval: (query) => {
      const posts = query.state.data?.pages.flatMap((page) => page.items) ?? [];
      return posts.some((post) => post.status === 'scheduled' || post.status === 'publishing')
        ? 30_000
        : false;
    },
  });
}

export function useSocialDashboard() {
  return useQuery({
    queryKey: [...KEY, 'dashboard'],
    queryFn: () => api<SocialDashboard>('/admin/social/dashboard'),
    refetchInterval: 5 * 60_000,
  });
}

export function useReelStats() {
  return useQuery({
    queryKey: [...KEY, 'reels'],
    queryFn: () => api<ReelStats[]>('/admin/social/reels', { params: { limit: '100' } }),
  });
}

/** Posts anything due and reads stale numbers now, instead of at the next hourly check. */
export function useCheckNow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await api<{ started: boolean }>('/admin/social/check-now', { method: 'POST' });
      await new Promise((resolve) => setTimeout(resolve, 8_000));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** Asks the API to read every recent post's numbers again; the stats reload shortly after. */
export function useRefreshStats() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await api<{ started: boolean }>('/admin/social/stats/refresh', { method: 'POST' });
      // The platforms answer in a few seconds; reading sooner would show the old numbers.
      await new Promise((resolve) => setTimeout(resolve, 8_000));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** Sends the browser to the platform's consent screen. It comes back to /social. */
export async function startConnecting(provider: SocialProvider): Promise<void> {
  const { url } = await api<ConnectUrl>(`/admin/social/${provider}/connect-url`);
  window.location.assign(url);
}

export async function uploadImage(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const { url } = await api<ImageUploaded>('/admin/social/images', { method: 'POST', body: form });
  return url;
}

/**
 * A JPEG of the reel's frame at one second (or its first frame, if shorter), made in
 * the browser from the file itself, for the queue and the stats table.
 */
export function captureThumbnail(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    const done = (result: File | null) => {
      URL.revokeObjectURL(url);
      if (result) resolve(result);
      else reject(new Error('No frame could be read from the video.'));
    };
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.onerror = () => done(null);
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(1, video.duration / 2 || 0);
    };
    video.onseeked = () => {
      const canvas = document.createElement('canvas');
      const scale = 480 / Math.max(video.videoHeight, 1);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = 480;
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => done(blob ? new File([blob], 'thumbnail.jpg', { type: 'image/jpeg' }) : null),
        'image/jpeg',
        0.85,
      );
    };
    video.src = url;
  });
}

class DirectUploadBlockedError extends Error {}

/** PUTs the file to a signed storage link, reporting progress from 0 to 1. */
function putToStorage(url: string, file: File, onProgress: (share: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.setRequestHeader('Content-Type', 'video/mp4');
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    // Status 0 means the browser stopped the request, almost always because the
    // bucket does not allow uploads from this site (CORS); the API path still works.
    request.onerror = () => reject(new DirectUploadBlockedError());
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new ApiError('Storage refused the upload. Try again.', request.status));
    request.send(file);
  });
}

const uploadedSchema = z.object({ key: z.string(), url: z.string(), size_bytes: z.number() });

/**
 * Uploads a reel. It goes straight to storage when the bucket allows it (fast,
 * any size up to the limit), and through the API otherwise.
 */
export async function uploadVideo(
  file: File,
  onProgress: (share: number) => void,
): Promise<VideoUploaded> {
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
    throw new ApiError(`The video is larger than ${MAX_VIDEO_MB} MB.`, null);
  }
  const start = await api<VideoUploadUrl>('/admin/social/videos/upload-url', {
    method: 'POST',
    body: { size_bytes: file.size },
  });
  try {
    await putToStorage(start.upload_url, file, onProgress);
    return uploadedSchema.parse(
      await api<VideoUploaded>('/admin/social/videos/confirm', {
        method: 'POST',
        body: { key: start.key },
      }),
    );
  } catch (error) {
    if (!(error instanceof DirectUploadBlockedError)) throw error;
  }
  onProgress(0);
  const form = new FormData();
  form.append('file', file);
  return uploadedSchema.parse(
    await api<VideoUploaded>('/admin/social/videos', {
      method: 'POST',
      body: form,
      timeoutMs: 10 * 60_000,
    }),
  );
}

function useSocialMutation<T>(fn: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDisconnect() {
  return useSocialMutation((accountId: string) =>
    api<void>(`/admin/social/accounts/${accountId}`, { method: 'DELETE' }),
  );
}

export function useSavePost() {
  return useSocialMutation(({ id, body }: { id: string | null; body: SocialPostWrite }) =>
    id
      ? api<SocialPost>(`/admin/social/posts/${id}`, { method: 'PUT', body })
      : api<SocialPost>('/admin/social/posts', { method: 'POST', body }),
  );
}

export function useSchedulePost() {
  return useSocialMutation(({ id, at }: { id: string; at: string | null }) =>
    api<SocialPost>(`/admin/social/posts/${id}/schedule`, { method: 'POST', body: { at } }),
  );
}

/** Saves a new order for scheduled posts; they trade times, so no time changes. */
export function useReorderQueue() {
  return useSocialMutation((postIds: string[]) =>
    api<SocialPost[]>('/admin/social/queue/order', { method: 'POST', body: { post_ids: postIds } }),
  );
}

export function usePostAction() {
  return useSocialMutation(({ id, action }: { id: string; action: 'unschedule' | 'retry' }) =>
    api<SocialPost>(`/admin/social/posts/${id}/${action}`, { method: 'POST' }),
  );
}

/**
 * Sends the post now, skipping the three-hour wait (never alongside another send):
 * to one platform, or to every platform it is not up on yet.
 */
export function useUploadNow() {
  return useSocialMutation(({ id, platform }: { id: string; platform?: SocialPlatform }) =>
    api<SocialPost>(`/admin/social/posts/${id}/upload-now`, {
      method: 'POST',
      params: platform ? { platform } : undefined,
    }),
  );
}

export function useDeletePost() {
  return useSocialMutation((id: string) =>
    api<void>(`/admin/social/posts/${id}`, { method: 'DELETE' }),
  );
}
