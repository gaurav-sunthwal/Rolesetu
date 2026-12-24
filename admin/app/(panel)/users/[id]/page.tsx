'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';

import { UserBillingCard } from '@/components/billing/UserBillingCard';
import { ExtensionTimeline } from '@/components/ExtensionTimeline';
import { PosthogUserCard } from '@/components/Posthog';
import { ResumeModal } from '@/components/ResumeModal';
import { UserEmail } from '@/components/UserEmail';
import { TopFive } from '@/components/TopFive';
import {
  Badge,
  button,
  Card,
  Empty,
  ErrorNote,
  Loading,
  PageHeader,
  td,
  th,
  dangerButton,
  field,
  primaryButton,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatBytes, formatDate, formatDateTime, timeAgo } from '@/lib/format';
import type { AccountDeleted, UserDetail } from '@/lib/types';

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-ink-3 text-xs font-medium">{label}</dt>
      <dd className="mt-1 text-sm">{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <h2 className="border-line text-ink border-b px-4 py-3 text-[15px] font-medium">{title}</h2>
      {children}
    </Card>
  );
}

function ProfileSection({ profile }: { profile: UserDetail['profile'] }) {
  if (!profile) {
    return (
      <Section title="Profile">
        <Empty>This person has not added a profile or resume yet.</Empty>
      </Section>
    );
  }
  return (
    <Section title="Profile">
      <dl className="grid grid-cols-2 gap-5 p-4 lg:grid-cols-4">
        <Fact label="Name">{profile.full_name ?? '—'}</Fact>
        <Fact label="Headline">{profile.headline ?? '—'}</Fact>
        <Fact label="Field">{profile.field_key ?? '—'}</Fact>
        <Fact label="Titles suggest">{profile.inferred_field_key ?? '—'}</Fact>
        <Fact label="Location">{profile.location ?? '—'}</Fact>
        <Fact label="Completeness">{profile.completeness}%</Fact>
        {profile.scope_summary ? (
          <div className="col-span-2 lg:col-span-4">
            <Fact label="Scope">{profile.scope_summary}</Fact>
          </div>
        ) : null}
      </dl>
      <div className="border-line space-y-4 border-t p-4 text-sm">
        <div>
          <p className="text-ink-3 text-xs font-medium">Skills ({profile.skills.length})</p>
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            {profile.skills.length === 0
              ? '—'
              : profile.skills.map((skill) => <Badge key={skill.id}>{skill.name}</Badge>)}
          </p>
        </div>
        <div>
          <p className="text-ink-3 text-xs font-medium">Experience ({profile.experience.length})</p>
          <ul className="mt-1.5 space-y-1">
            {profile.experience.length === 0
              ? '—'
              : profile.experience.map((job) => (
                  <li key={job.id}>
                    <span className="font-medium">{job.title}</span> at {job.company}
                    <span className="text-ink-3">
                      {job.start ? ` · ${job.start} to ${job.end ?? 'present'}` : ''}
                    </span>
                  </li>
                ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

/** Deleting is final, so the admin has to type the account's email address first. */
const FIREBASE_USERS_URL = `https://console.firebase.google.com/project/${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}/authentication/users`;

function ResumeFiles({ userId, resumes }: { userId: string; resumes: UserDetail['resumes'] }) {
  const [open, setOpen] = useState<UserDetail['resumes'][number] | null>(null);

  return (
    <Section title={`Resume files (${resumes.length})`}>
      {resumes.length === 0 ? (
        <Empty>No resume uploaded.</Empty>
      ) : (
        <ul className="divide-line divide-y text-sm">
          {resumes.map((resume) => (
            <li key={resume.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <span className="font-medium">{resume.filename}</span>
              <span className="text-ink-3">{formatBytes(resume.size_bytes)}</span>
              <span className="text-ink-3">{formatDateTime(resume.created_at)}</span>
              <Badge>{resume.status}</Badge>
              <button onClick={() => setOpen(resume)} className={`${button} ml-auto`}>
                View resume
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="border-line text-ink-3 border-t px-4 py-2.5 text-xs">
        Open a resume only to help this person.
      </p>
      {open && (
        <ResumeModal
          filePath={`/admin/users/${userId}/resumes/${open.id}/file`}
          filename={open.filename}
          onClose={() => setOpen(null)}
        />
      )}
    </Section>
  );
}

function DeleteAccount({ id, email }: { id: string; email: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState('');
  const [leftover, setLeftover] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: () =>
      api<AccountDeleted>(`/admin/users/${id}`, {
        method: 'DELETE',
        params: { confirm_email: typed },
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
      // The data is gone either way; stay here only to say what is left to do by hand.
      if (result.sign_in_removed) router.replace('/users');
      else setLeftover(result.note ?? 'Remove the sign-in in the Firebase console.');
    },
  });
  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  if (leftover) {
    return (
      <Card className="p-4 ring-amber-200">
        <h2 className="text-[15px] font-medium text-amber-900">
          Data deleted, sign-in still there
        </h2>
        <p className="text-ink-2 mt-1 max-w-2xl text-sm">
          Everything Rolesetu stored for {email} is gone. Their Firebase sign-in was not removed:{' '}
          {leftover}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={FIREBASE_USERS_URL} target="_blank" rel="noreferrer" className={primaryButton}>
            Open Firebase users
          </a>
          <button onClick={() => router.replace('/users')} className={button}>
            Back to users
          </button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-4 ring-red-200">
      <h2 className="text-[15px] font-medium text-red-800">Delete this account</h2>
      <p className="text-ink-2 mt-1 max-w-2xl text-sm">
        Removes the profile, resume files, job checks, applications, saved answers and the Gmail
        connection, then their Google sign-in. It cannot be undone.
      </p>
      <form
        className="mt-4 flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (matches) remove.mutate();
        }}
      >
        <input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          aria-label={`Type ${email} to confirm`}
          placeholder={`Type ${email} to confirm`}
          autoComplete="off"
          className={`w-80 max-w-full ${field}`}
        />
        <button
          disabled={!matches || remove.isPending}
          className={`${dangerButton} disabled:opacity-40`}
        >
          {remove.isPending ? 'Deleting…' : 'Delete account'}
        </button>
      </form>
      {remove.isError && (
        <p role="alert" className="text-bad mt-2 text-sm font-medium">
          {errorMessage(remove.error)}
        </p>
      )}
    </Card>
  );
}

export default function UserPage() {
  const { id } = useParams<{ id: string }>();
  const detail = useQuery({
    queryKey: ['admin', 'user', id],
    queryFn: () => api<UserDetail>(`/admin/users/${id}`),
    // One person's data: read when the page opens, not again in the background.
    staleTime: Infinity,
  });

  if (detail.isPending) {
    return (
      <Card>
        <Loading rows={8} />
      </Card>
    );
  }
  if (detail.isError) {
    return (
      <Card>
        <ErrorNote message={errorMessage(detail.error)} onRetry={() => detail.refetch()} />
      </Card>
    );
  }
  const { user, profile, job_checks, applications, resumes, gmail_last_synced_at } = detail.data;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/users" className="text-ink-3 hover:text-ink text-sm font-medium">
          ← Users
        </Link>
        <PageHeader title={user.name ?? user.email} subtitle={user.name ? user.email : undefined} />
      </div>

      <Card>
        <dl className="grid grid-cols-2 gap-5 p-4 lg:grid-cols-4">
          <Fact label="Joined">{formatDate(user.created_at)}</Fact>
          <Fact label="Job checks">{user.job_checks}</Fact>
          <Fact label="Applications">{user.applications}</Fact>
          <Fact label="Gmail">
            {user.gmail_connected
              ? `Connected${gmail_last_synced_at ? `, synced ${timeAgo(gmail_last_synced_at)}` : ''}`
              : 'Not connected'}
          </Fact>
        </dl>
      </Card>

      <UserBillingCard userId={user.id} email={user.email} />

      <ProfileSection profile={profile} />

      <ResumeFiles userId={user.id} resumes={resumes} />

      <Section title="Recent job checks">
        {job_checks.length === 0 ? (
          <Empty>No job checks yet.</Empty>
        ) : (
          <TopFive>
            <table className="stack w-full text-sm">
              <thead className="border-line border-b">
                <tr>
                  <th className={th}>Role</th>
                  <th className={th}>Company</th>
                  <th className={th}>Score</th>
                  <th className={th}>Status</th>
                  <th className={th}>When</th>
                </tr>
              </thead>
              <tbody className="divide-line divide-y">
                {job_checks.map((check) => (
                  <tr key={check.id}>
                    <td data-lead data-label="Role" className={td}>
                      {check.url ? (
                        <a
                          href={check.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium hover:underline"
                        >
                          {check.role ?? 'Untitled job'}
                        </a>
                      ) : (
                        <span className="font-medium">{check.role ?? 'Untitled job'}</span>
                      )}
                    </td>
                    <td data-label="Company" className={`${td} text-ink-2`}>
                      {check.company ?? '—'}
                    </td>
                    <td data-label="Score" className={`${td} font-medium tabular-nums`}>
                      {check.score ?? '—'}
                    </td>
                    <td data-label="Status" className={td}>
                      <Badge
                        tone={
                          check.status === 'completed'
                            ? 'green'
                            : check.status === 'failed'
                              ? 'red'
                              : 'amber'
                        }
                      >
                        {check.status}
                      </Badge>
                    </td>
                    <td data-label="When" className={`${td} text-ink-2`}>
                      {timeAgo(check.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TopFive>
        )}
      </Section>

      <Section title="Recent applications">
        {applications.length === 0 ? (
          <Empty>No applications tracked yet.</Empty>
        ) : (
          <TopFive>
            <table className="stack w-full text-sm">
              <thead className="border-line border-b">
                <tr>
                  <th className={th}>Role</th>
                  <th className={th}>Company</th>
                  <th className={th}>Status</th>
                  <th className={th}>Score</th>
                  <th className={th}>Added</th>
                </tr>
              </thead>
              <tbody className="divide-line divide-y">
                {applications.map((item) => (
                  <tr key={item.id}>
                    <td data-lead data-label="Role" className={`${td} font-medium`}>
                      {item.role}
                    </td>
                    <td data-label="Company" className={`${td} text-ink-2`}>
                      {item.company}
                    </td>
                    <td data-label="Status" className={td}>
                      <Badge tone="blue">{item.status}</Badge>
                    </td>
                    <td data-label="Score" className={`${td} tabular-nums`}>
                      {item.match_score ?? '—'}
                    </td>
                    <td data-label="Added" className={`${td} text-ink-2`}>
                      {timeAgo(item.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TopFive>
        )}
      </Section>

      <ExtensionTimeline userId={user.id} />

      <PosthogUserCard userId={user.id} />

      <UserEmail userId={user.id} sent={detail.data.panel_emails} />

      <DeleteAccount id={user.id} email={user.email} />
    </div>
  );
}
