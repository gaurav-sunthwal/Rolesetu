'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Suspense, useState } from 'react';

import { ResumeModal } from '@/components/ResumeModal';
import {
  Badge,
  button,
  Card,
  Empty,
  ErrorNote,
  Loading,
  LoadMore,
  PageHeader,
  pill,
  pillRow,
  td,
  th,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatBytes, formatDateTime } from '@/lib/format';
import type { AtsUploadPage, AtsUploadRow } from '@/lib/types';
import { useUrlFilter } from '@/lib/url-filter';

const OUTCOMES = {
  scored: { label: 'Scored', tone: 'green' },
  not_a_resume: { label: 'Not a resume', tone: 'amber' },
  too_little_text: { label: 'Too little text', tone: 'red' },
} as const;

function AtsUploads() {
  const [outcome, setOutcome] = useUrlFilter('outcome');
  const [open, setOpen] = useState<AtsUploadRow | null>(null);
  const uploads = useInfiniteQuery({
    queryKey: ['admin', 'ats-uploads', outcome],
    queryFn: ({ pageParam }) =>
      api<AtsUploadPage>('/admin/ats-uploads', {
        params: { outcome: outcome ?? undefined, cursor: pageParam },
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    staleTime: 0,
  });
  const rows = uploads.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <>
      <PageHeader
        title="ATS uploads"
        subtitle="Every resume sent to the free ATS checker, newest first. Open one only to improve the checker."
      />
      <div className={`${pillRow} mb-6`} role="group" aria-label="Filter by result">
        <button onClick={() => setOutcome(null)} aria-pressed={!outcome} className={pill(!outcome)}>
          All
        </button>
        {Object.entries(OUTCOMES).map(([key, { label }]) => (
          <button
            key={key}
            onClick={() => setOutcome(key)}
            aria-pressed={outcome === key}
            className={pill(outcome === key)}
          >
            {label}
          </button>
        ))}
      </div>
      <Card>
        {uploads.isPending ? (
          <Loading />
        ) : uploads.isError ? (
          <ErrorNote message={errorMessage(uploads.error)} onRetry={() => uploads.refetch()} />
        ) : rows.length === 0 ? (
          <Empty>No resumes uploaded yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="stack w-full text-sm">
              <thead className="border-line border-b">
                <tr>
                  <th className={th}>When</th>
                  <th className={th}>On the resume</th>
                  <th className={th}>Account</th>
                  <th className={th}>File</th>
                  <th className={th}>Result</th>
                  <th className={th}>Score</th>
                  <th className={th}>
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-line divide-y">
                {rows.map((upload) => {
                  const result = OUTCOMES[upload.outcome as keyof typeof OUTCOMES] ?? {
                    label: upload.outcome,
                    tone: 'zinc' as const,
                  };
                  return (
                    <tr key={upload.id}>
                      <td data-label="When" className={`${td} text-ink-2 whitespace-nowrap`}>
                        {formatDateTime(upload.created_at)}
                      </td>
                      <td data-lead data-label="On the resume" className={td}>
                        <div className="font-medium">{upload.name ?? '—'}</div>
                        <div className="text-ink-3">{upload.email ?? 'No email found'}</div>
                      </td>
                      <td data-label="Account" className={td}>
                        {upload.user_id ? (
                          <Link href={`/users/${upload.user_id}`} className="hover:underline">
                            {upload.user_email}
                          </Link>
                        ) : (
                          <span className="text-ink-3">Signed out</span>
                        )}
                      </td>
                      <td data-label="File" className={`${td} text-ink-2 whitespace-nowrap`}>
                        {upload.kind === 'pdf' ? 'PDF' : 'Pasted text'} ·{' '}
                        {formatBytes(upload.size_bytes)}
                      </td>
                      <td data-label="Result" className={td}>
                        <Badge tone={result.tone}>{result.label}</Badge>
                      </td>
                      <td data-label="Score" className={`${td} font-medium tabular-nums`}>
                        {upload.score ?? '—'}
                      </td>
                      <td data-wide className={td}>
                        <button onClick={() => setOpen(upload)} className={button}>
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <LoadMore
          show={uploads.hasNextPage}
          busy={uploads.isFetchingNextPage}
          onClick={() => uploads.fetchNextPage()}
        />
      </Card>
      {open && (
        <ResumeModal
          filePath={`/admin/ats-uploads/${open.id}/file`}
          filename={`${open.name ?? open.email ?? 'Resume'} · ${formatDateTime(open.created_at)}`}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

export default function AtsUploadsPage() {
  return (
    <Suspense>
      <AtsUploads />
    </Suspense>
  );
}
