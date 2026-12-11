import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';

import { profileKeys } from '@/features/profile/hooks';
import {
  type ApplyMode,
  applyResume,
  deleteResume,
  fillFromResume,
  getLatestResume,
  type Resume,
  uploadResume,
} from '@/features/resume/api';
import { errorMessage } from '@/lib/api/client';

const latestKey = ['resume', 'latest'] as const;

export function useLatestResume() {
  return useQuery({
    queryKey: latestKey,
    queryFn: getLatestResume,
    // While the AI is still reading it in the background, look again shortly.
    refetchInterval: (query) => (query.state.data?.ai_status === 'pending' ? 2000 : false),
  });
}

export function useUploadResume() {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState(0);
  const mutation = useMutation({
    mutationFn: (file: File) => {
      setProgress(0);
      return uploadResume(file, setProgress);
    },
    onSuccess: (resume) => queryClient.setQueryData<Resume | null>(latestKey, resume),
  });
  return { ...mutation, progress };
}

/**
 * Saves a resume without making anyone wait: returns at once, and the upload carries
 * on across pages. A notice stays up until it lands; if it fails, the notice says why
 * and offers Retry, so a file is never dropped silently.
 */
export function useSaveResumeInBackground() {
  const queryClient = useQueryClient();
  return function save(file: File) {
    const notice = toast.loading(`Saving ${file.name} as your resume…`);
    uploadResume(file, () => {}).then(
      (resume) => {
        queryClient.setQueryData<Resume | null>(latestKey, resume);
        toast.success('Resume saved. On Profile, choose how to add it.', { id: notice });
      },
      (error: unknown) =>
        toast.error(`Your resume was not saved: ${errorMessage(error)}`, {
          id: notice,
          duration: Infinity,
          action: { label: 'Retry', onClick: () => save(file) },
        }),
    );
  };
}

/** Upload and fill the profile in one go: for an empty profile, nothing to ask. */
export function useFillFromResume() {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState(0);
  const mutation = useMutation({
    mutationFn: (file: File) => {
      setProgress(0);
      return fillFromResume(file, setProgress);
    },
    onSuccess: ({ resume, profile }) => {
      queryClient.setQueryData<Resume | null>(latestKey, resume);
      queryClient.setQueryData(profileKeys.profile, profile);
    },
  });
  return { ...mutation, progress };
}

export function useApplyResume() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, mode }: { id: string; mode: ApplyMode }) => applyResume(id, mode),
    onSuccess: ({ resume, profile }) => {
      queryClient.setQueryData<Resume | null>(latestKey, resume);
      queryClient.setQueryData(profileKeys.profile, profile);
    },
  });
}

export function useDeleteResume() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteResume,
    onSuccess: () => queryClient.setQueryData<Resume | null>(latestKey, null),
  });
}
