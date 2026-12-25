'use client';

import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { JobCard } from '@/features/job-market/job-card';
import { api, errorMessage } from '@/lib/api/client';
import type { MarketJobPage } from '@/lib/api/types';
import { cn } from '@/lib/utils';

type Option = { value: string; label: string };
type Filters = { q: string; city: string; role: string; company: string; freshers: boolean };

const NONE: Filters = { q: '', city: '', role: '', company: '', freshers: false };

async function fetchJobs(filters: Filters, offset: number, limit: number) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  const q = filters.q.trim();
  if (q) params.set('q', q);
  if (filters.city) params.set('city', filters.city);
  if (filters.role) params.set('role', filters.role);
  if (filters.company) params.set('company', filters.company);
  if (filters.freshers) params.set('freshers', 'true');
  const { data } = await api.get<MarketJobPage>(`/public/job-market/jobs?${params}`);
  return data;
}

function Filter({
  label,
  all,
  options,
  value,
  onChange,
}: {
  label: string;
  all: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
}) {
  const items = [{ value: '', label: all }, ...options];
  return (
    <Select items={items} value={value} onValueChange={(next) => onChange(next ?? '')}>
      <SelectTrigger
        aria-label={label}
        className="bg-card w-full data-[size=default]:h-10 sm:w-auto sm:min-w-40"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Every listed job, searchable and filterable in place. The server renders the newest
 * page first, so the jobs show at once and crawlers see them; filters then ask the API.
 */
export function JobBoard({
  initial,
  perPage,
  cities,
  roles,
  companies,
}: {
  initial: MarketJobPage;
  perPage: number;
  cities: Option[];
  roles: Option[];
  companies: Option[];
}) {
  const [filters, setFilters] = useState<Filters>(NONE);
  // One request once typing pauses, not one per key.
  const [deferred, setDeferred] = useState<Filters>(NONE);
  useEffect(() => {
    const timer = setTimeout(() => setDeferred(filters), 300);
    return () => clearTimeout(timer);
  }, [filters]);
  const untouched = JSON.stringify(deferred) === JSON.stringify(NONE);

  const query = useInfiniteQuery({
    queryKey: ['job-board', deferred],
    queryFn: ({ pageParam }) => fetchJobs(deferred, pageParam, perPage),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const shown = pages.reduce((sum, page) => sum + page.items.length, 0);
      return shown < last.total ? shown : undefined;
    },
    initialData: untouched ? { pages: [initial], pageParams: [0] } : undefined,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
  });

  const jobs = query.data?.pages.flatMap((page) => page.items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;
  const set = (change: Partial<Filters>) => setFilters((current) => ({ ...current, ...change }));
  const filtering = JSON.stringify(filters) !== JSON.stringify(NONE);
  const updating = query.isPlaceholderData || filters !== deferred;

  return (
    <div>
      <div className="bg-background/90 z-10 -mx-1 grid grid-cols-2 gap-2 px-1 py-3 backdrop-blur sm:sticky sm:top-16 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
        <label className="relative col-span-2 min-w-0 flex-1 sm:min-w-64">
          <span className="sr-only">Search jobs by title or company</span>
          <Search
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            type="search"
            value={filters.q}
            onChange={(event) => set({ q: event.target.value })}
            placeholder="Search a title or company, e.g. data engineer"
            maxLength={80}
            className="bg-card h-10 pl-9"
          />
        </label>
        <Filter
          label="City"
          all="All cities"
          options={cities}
          value={filters.city}
          onChange={(city) => set({ city })}
        />
        <Filter
          label="Role"
          all="All roles"
          options={roles}
          value={filters.role}
          onChange={(role) => set({ role })}
        />
        <Filter
          label="Company"
          all="All companies"
          options={companies}
          value={filters.company}
          onChange={(company) => set({ company })}
        />
        <button
          type="button"
          aria-pressed={filters.freshers}
          onClick={() => set({ freshers: !filters.freshers })}
          className={cn(
            'focus-visible:ring-ring/60 h-10 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2',
            filters.freshers
              ? 'bg-primary text-primary-foreground border-primary'
              : 'bg-card hover:border-foreground/30',
          )}
        >
          Freshers only
        </button>
      </div>

      <div
        className="mt-3 flex min-h-8 items-center justify-between gap-4 text-sm"
        aria-live="polite"
      >
        <p className="text-muted-foreground">
          {query.isError && !query.data
            ? null
            : `${total.toLocaleString('en-IN')} ${total === 1 ? 'job' : 'jobs'}${filtering ? ' match' : ' listed now'}`}
        </p>
        {filtering ? (
          <button
            type="button"
            onClick={() => setFilters(NONE)}
            className="text-primary inline-flex items-center gap-1 font-medium hover:underline"
          >
            <X aria-hidden className="size-4" />
            Clear filters
          </button>
        ) : null}
      </div>

      {query.isError && !query.data ? (
        <div role="alert" className="mt-4 rounded-2xl border p-6">
          <p className="font-medium">The jobs could not be loaded.</p>
          <p className="text-muted-foreground mt-1 text-sm">{errorMessage(query.error)}</p>
          <Button variant="outline" className="mt-4" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : query.isPending ? (
        <ul className="mt-4 grid gap-4 md:grid-cols-2" aria-busy="true">
          {Array.from({ length: 6 }, (_, index) => (
            <li key={index}>
              <Skeleton className="h-40 rounded-2xl" />
            </li>
          ))}
        </ul>
      ) : jobs.length ? (
        <>
          <ul
            className={cn(
              'mt-4 grid grid-cols-1 gap-4 transition-opacity motion-reduce:transition-none md:grid-cols-2',
              updating && 'opacity-60',
            )}
            aria-busy={updating}
          >
            {jobs.map((job) => (
              <li key={job.key}>
                <JobCard job={job} />
              </li>
            ))}
          </ul>
          {query.hasNextPage ? (
            <div className="mt-8 flex flex-col items-center gap-2">
              <Button
                variant="outline"
                size="lg"
                onClick={() => void query.fetchNextPage()}
                disabled={query.isFetchingNextPage}
              >
                {query.isFetchingNextPage ? 'Loading…' : 'Show more jobs'}
              </Button>
              <p className="text-muted-foreground text-sm">
                Showing {jobs.length.toLocaleString('en-IN')} of {total.toLocaleString('en-IN')}
              </p>
            </div>
          ) : null}
        </>
      ) : (
        <div className="mt-4 rounded-2xl border border-dashed p-10 text-center">
          <p className="font-medium">No jobs match these filters.</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Try fewer words, another city, or clear the filters to see every job.
          </p>
          <Button variant="outline" className="mt-4" onClick={() => setFilters(NONE)}>
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
}
