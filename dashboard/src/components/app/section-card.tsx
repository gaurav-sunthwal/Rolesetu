import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    // Open section, not a box: a hairline above and the title carry the grouping.
    <section className={cn('border-t pt-6 sm:pt-8', className)}>
      {title ? (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {/* Same section label as the Overview, so every page reads alike. */}
            <h2 className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
              {title}
            </h2>
            {description ? (
              <p className="text-muted-foreground mt-1 text-sm">{description}</p>
            ) : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}
