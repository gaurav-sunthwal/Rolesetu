'use client';

import { useState, type ReactNode } from 'react';

import { button } from '@/components/ui';

/**
 * A list or table that opens on its first five rows, with a button for the rest.
 * The rows are hidden by CSS (`.top-five`), so any `<table>`, `<ul>` or `<ol>`
 * works unchanged and the button only appears when there are more than five.
 */
export function TopFive({ children }: { children: ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <div className="top-five" data-all={all || undefined}>
      <div className="top-five-rows overflow-x-auto">{children}</div>
      <div className="top-five-more px-4 py-3 text-center">
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={button}>
          {all ? 'Show top 5' : 'Show all'}
        </button>
      </div>
    </div>
  );
}
