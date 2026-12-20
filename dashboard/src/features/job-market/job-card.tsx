import { ArrowUpRight, Briefcase, CalendarDays, MapPin } from 'lucide-react';
import Link from 'next/link';

import { experience, formatDay, jobPath } from '@/features/job-market/paths';
import type { MarketJob } from '@/lib/api/types';

const WORK_MODE = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site', not_stated: null };
const SKILLS_SHOWN = 4;

/** One job as a card: who, where, when, how senior, and the skills it asks for. */
export function JobCard({ job }: { job: MarketJob }) {
  const years = experience(job);
  const mode = WORK_MODE[job.work_mode];
  const extra = job.skills.length - SKILLS_SHOWN;
  return (
    <Link
      href={jobPath(job)}
      className="group bg-card hover:border-foreground/25 focus-visible:ring-ring/60 flex h-full flex-col gap-4 rounded-2xl border p-5 transition-[border-color,box-shadow,translate] duration-200 outline-none hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/5 focus-visible:ring-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl text-base font-semibold"
        >
          {job.company.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-snug font-medium text-pretty">{job.title}</span>
          <span className="text-muted-foreground mt-0.5 block text-sm">{job.company}</span>
        </span>
        <ArrowUpRight
          aria-hidden
          className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none"
        />
      </div>

      <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
        <li className="flex min-w-0 items-center gap-1.5">
          <MapPin aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">{job.location}</span>
        </li>
        {years ? (
          <li className="flex items-center gap-1.5">
            <Briefcase aria-hidden className="size-3.5 shrink-0" />
            {years}
          </li>
        ) : null}
        <li className="flex items-center gap-1.5">
          <CalendarDays aria-hidden className="size-3.5 shrink-0" />
          Posted {formatDay(job.posted_on ?? job.first_seen)}
        </li>
      </ul>

      {mode || job.skills.length ? (
        <ul className="mt-auto flex flex-wrap gap-1.5 text-xs font-medium">
          {mode ? (
            <li className="bg-primary/10 text-primary rounded-full px-2.5 py-1">{mode}</li>
          ) : null}
          {job.skills.slice(0, SKILLS_SHOWN).map((skill) => (
            <li key={skill} className="bg-muted rounded-full px-2.5 py-1">
              {skill}
            </li>
          ))}
          {extra > 0 ? <li className="text-muted-foreground px-1 py-1">+{extra} more</li> : null}
        </ul>
      ) : null}
    </Link>
  );
}
