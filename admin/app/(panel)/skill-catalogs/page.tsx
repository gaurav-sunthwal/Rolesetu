'use client';

import { useQuery } from '@tanstack/react-query';

import { Badge, Card, Empty, ErrorNote, Loading, PageHeader } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { DomainCatalog } from '@/lib/types';

export default function SkillCatalogsPage() {
  const list = useQuery({
    queryKey: ['admin', 'domain-catalogs'],
    queryFn: () => api<DomainCatalog[]>('/admin/domain-catalogs'),
  });

  return (
    <>
      <PageHeader
        title="Skill catalogs"
        subtitle="One dictionary per field, generated once and reused for every person in that field. A new resume does not rebuild it. Software and data stay in the hand-written list and do not appear here."
      />
      {list.isPending ? <Loading /> : null}
      {list.isError ? <ErrorNote message={errorMessage(list.error)} /> : null}
      {list.data?.length === 0 ? <Empty>No field dictionary has been generated yet.</Empty> : null}
      <div className="space-y-4">
        {list.data?.map((catalog) => (
          <Card key={catalog.field_key}>
            <div className="border-line flex flex-wrap items-center gap-2 border-b px-4 py-3">
              <h2 className="text-ink text-[15px] font-medium">{catalog.field_key}</h2>
              <Badge>{catalog.source}</Badge>
              <span className="text-ink-3 text-xs">
                {catalog.created_at ? formatDateTime(catalog.created_at) : '—'}
              </span>
            </div>
            <div className="space-y-3 p-4">
              <p className="flex flex-wrap gap-1.5">
                {catalog.core_skill_names.map((name) => (
                  <Badge key={name}>{name}</Badge>
                ))}
              </p>
              <pre className="bg-raised text-ink overflow-x-auto rounded-lg p-3 text-xs leading-5 whitespace-pre-wrap">
                {catalog.catalog_text}
              </pre>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
