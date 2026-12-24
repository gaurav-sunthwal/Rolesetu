'use client';

import { useQuery } from '@tanstack/react-query';

import { TopFive } from '@/components/TopFive';
import { Card, Empty, ErrorNote, Loading, td, th } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { PosthogRecording, PosthogUser } from '@/lib/types';

const duration = (seconds: number) =>
  seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`;

/** Session recordings, newest first, each opening in PostHog. */
export function Recordings({
  recordings,
  title = 'Session recordings',
}: {
  recordings: PosthogRecording[];
  title?: string;
}) {
  return (
    <Card>
      <h2 className="border-line text-ink border-b px-4 py-3 text-[15px] font-medium">
        {title} ({recordings.length})
      </h2>
      {recordings.length === 0 ? (
        <Empty>No recordings yet.</Empty>
      ) : (
        <TopFive>
          <table className="stack w-full text-sm">
            <thead className="border-line border-b">
              <tr>
                <th className={th}>When</th>
                <th className={th}>Who</th>
                <th className={th}>Length</th>
                <th className={th}>Started on</th>
                <th className={th}>
                  <span className="sr-only">Watch</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-line divide-y">
              {recordings.map((recording) => (
                <tr key={recording.id}>
                  <td data-label="When" className={`${td} whitespace-nowrap`}>
                    {formatDateTime(recording.start_time)}
                  </td>
                  <td data-lead data-label="Who" className={`${td} max-w-56 truncate`}>
                    {recording.person ?? '–'}
                  </td>
                  <td data-label="Length" className={`${td} tabular-nums`}>
                    {duration(recording.duration_seconds)}
                  </td>
                  <td data-label="Started on" className={`${td} text-ink-2 max-w-72 truncate`}>
                    {recording.start_url ?? '–'}
                  </td>
                  <td data-label="Watch" className={td}>
                    <a
                      href={recording.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-accent hover:underline"
                    >
                      Watch
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TopFive>
      )}
    </Card>
  );
}

/**
 * One user as PostHog knows them: where they first came from, their device, and
 * everything they did on the website and in the extension, with recordings.
 */
export function PosthogUserCard({ userId }: { userId: string }) {
  const person = useQuery({
    queryKey: ['admin', 'user', userId, 'posthog'],
    queryFn: () => api<PosthogUser>(`/admin/users/${userId}/posthog`),
    staleTime: 5 * 60_000,
  });

  const heading = (
    <div className="border-line flex items-center justify-between gap-3 border-b px-4 py-3">
      <h2 className="text-ink text-[15px] font-medium">Analytics (PostHog)</h2>
      {person.data?.person_url && (
        <a
          href={person.data.person_url}
          target="_blank"
          rel="noreferrer"
          className="text-accent text-sm hover:underline"
        >
          Open in PostHog
        </a>
      )}
    </div>
  );

  if (person.isPending) {
    return (
      <Card>
        {heading}
        <Loading rows={4} />
      </Card>
    );
  }
  if (person.isError) {
    return (
      <Card>
        {heading}
        <ErrorNote message={errorMessage(person.error)} onRetry={() => void person.refetch()} />
      </Card>
    );
  }
  const data = person.data;
  if (!data.configured || !data.found) {
    return (
      <Card>
        {heading}
        <Empty>
          {!data.configured
            ? 'PostHog is not connected: see the Product analytics page.'
            : data.problems.length > 0
              ? `PostHog could not be read: ${data.problems.join('; ')}`
              : 'PostHog has not seen this person sign in on the website yet.'}
        </Empty>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        {heading}
        {data.problems.length > 0 && (
          <p className="px-4 pt-3 text-xs text-amber-800">{data.problems.join('; ')}</p>
        )}
        <dl className="grid gap-x-6 gap-y-3 px-4 py-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {data.facts.map((fact) => (
            <div key={fact.label} className="min-w-0">
              <dt className="text-ink-3 text-xs">{fact.label}</dt>
              <dd className="text-ink truncate" title={fact.value}>
                {fact.label === 'First seen' ? formatDateTime(fact.value) : fact.value}
              </dd>
            </div>
          ))}
        </dl>
        {data.events.length === 0 ? (
          <Empty>No events in the last 90 days.</Empty>
        ) : (
          <div className="border-line border-t">
            <TopFive>
              <table className="w-full text-sm">
                <thead className="border-line border-b">
                  <tr>
                    <th className={th}>When</th>
                    <th className={th}>What</th>
                    <th className={th}>Where</th>
                  </tr>
                </thead>
                <tbody className="divide-line divide-y">
                  {data.events.map((event, index) => (
                    <tr key={`${event.at}-${index}`}>
                      <td className={`${td} whitespace-nowrap`}>{formatDateTime(event.at)}</td>
                      <td className={`${td} font-medium`}>
                        {event.event.replace(/^\$/, '').replaceAll('_', ' ')}
                      </td>
                      <td className={`${td} text-ink-2`}>{event.where ?? '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TopFive>
          </div>
        )}
      </Card>
      <Recordings recordings={data.recordings} title="Their recordings" />
    </div>
  );
}
