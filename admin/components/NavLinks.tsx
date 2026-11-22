'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { SOCIAL_ENABLED } from '@/lib/features';

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  users:
    'M16 20v-1.5A3.5 3.5 0 0 0 12.5 15h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7m10 9v-1.5a3.5 3.5 0 0 0-2.5-3.35M15 4.15a3.5 3.5 0 0 1 0 6.7',
  money: 'M3 7h18v10H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 10v.01M18 14v.01',
  alert:
    'M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  chart: 'M4 20V10m6 10V4m6 16v-7m4 7H2',
  trophy: 'M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 3m10-3h3a3 3 0 0 1-3 3',
  shield: 'M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6zM12 8v4m0 3h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2',
  funnel: 'M3 4h18l-7 9v6l-4 2v-8z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14m10 3-5-5',
  briefcase: 'M3 8h18v12H3zM8 8V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M3 13h18',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12m10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9 9h4.5a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3H15M12 7v2m0 6v2',
  puzzle:
    'M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v4h-4v-2a2 2 0 1 0-4 0v2H6v-4H4a2 2 0 1 1 0-4h2V6h4z',
  download: 'M12 3v12m-5-5 5 5 5-5M4 21h16',
  film: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M10 9l5 3-5 3z',
  megaphone: 'M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1m14-2a4 4 0 0 1 0 6',
  sparkles:
    'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  book: 'M4 4h10a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4zM18 20h2V8',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  more: 'M4 6h16M4 12h16M4 18h16',
} as const;

type IconName = keyof typeof ICONS;
type NavLink = { href: string; label: string; icon: IconName };
type NavGroup = { title: string; tone: string; links: NavLink[] };

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

// Every page, grouped by the question it answers. `tone` colours the group's tiles in the sheet.
const GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    tone: 'bg-indigo-50 text-indigo-600',
    links: [
      { href: '/', label: 'Dashboard', icon: 'home' },
      { href: '/activity', label: 'Activity', icon: 'chart' },
      { href: '/leaderboard', label: 'Leaderboard', icon: 'trophy' },
    ],
  },
  {
    title: 'People',
    tone: 'bg-sky-50 text-sky-600',
    links: [
      { href: '/users', label: 'Users', icon: 'users' },
      { href: '/waitlist', label: 'Waiting list', icon: 'clock' },
    ],
  },
  {
    title: 'Money',
    tone: 'bg-emerald-50 text-emerald-600',
    links: [
      { href: '/billing', label: 'Payments', icon: 'money' },
      { href: '/payment-funnel', label: 'Payment funnel', icon: 'funnel' },
    ],
  },
  {
    title: 'Product',
    tone: 'bg-violet-50 text-violet-600',
    links: [
      { href: '/job-checks', label: 'Job checks', icon: 'search' },
      { href: '/applications', label: 'Applications', icon: 'briefcase' },
      { href: '/previews', label: 'Landing previews', icon: 'eye' },
      { href: '/paid-reads', label: 'Paid page reads', icon: 'coin' },
    ],
  },
  {
    title: 'Extension',
    tone: 'bg-amber-50 text-amber-600',
    links: [
      { href: '/extension-usage', label: 'Extension usage', icon: 'puzzle' },
      { href: '/extension-installs', label: 'Installs', icon: 'download' },
    ],
  },
  {
    title: 'Growth',
    tone: 'bg-pink-50 text-pink-600',
    links: [
      ...(SOCIAL_ENABLED ? [{ href: '/social', label: 'Reels', icon: 'film' as const }] : []),
    ],
  },
  {
    title: 'System',
    tone: 'bg-rose-50 text-rose-600',
    links: [
      { href: '/ai-calls', label: 'AI calls', icon: 'sparkles' },
      { href: '/errors', label: 'Errors', icon: 'alert' },
      { href: '/skill-catalogs', label: 'Skill catalogs', icon: 'book' },
    ],
  },
];

const SHOWN_GROUPS = GROUPS.filter((group) => group.links.length > 0);
const ALL_LINKS = GROUPS.flatMap((group) => group.links);

function isActive(href: string, pathname: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/** The name of the page being shown, for the mobile top bar. */
export function useCurrentPageLabel(): string {
  const pathname = usePathname();
  return ALL_LINKS.find((link) => isActive(link.href, pathname))?.label ?? 'Admin';
}

/** The desktop sidebar: every page as a list, grouped. */
export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="space-y-5" aria-label="Admin">
      {SHOWN_GROUPS.map((group) => (
        <div key={group.title}>
          <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-widest text-zinc-400 uppercase">
            {group.title}
          </p>
          <ul className="space-y-0.5">
            {group.links.map((link) => {
              const active = isActive(link.href, pathname);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm font-medium transition ${active ? 'bg-zinc-900 text-white shadow-md shadow-zinc-900/15' : 'text-zinc-600 hover:bg-zinc-900/[0.04] hover:text-zinc-950'}`}
                  >
                    <Icon
                      name={link.icon}
                      className={`size-4 ${active ? 'text-white' : 'text-zinc-400'}`}
                    />
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** The phone "More" sheet: every page as a tile, like an app launcher. */
export function NavGrid({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="space-y-5" aria-label="All pages">
      {SHOWN_GROUPS.map((group) => (
        <div key={group.title}>
          <p className="px-1 pb-2 text-[11px] font-semibold tracking-widest text-zinc-400 uppercase">
            {group.title}
          </p>
          <ul className="grid grid-cols-3 gap-2">
            {group.links.map((link) => {
              const active = isActive(link.href, pathname);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={`flex h-full flex-col items-center gap-2 rounded-2xl px-1.5 py-3 text-center text-xs leading-tight font-semibold transition active:scale-95 ${active ? 'bg-zinc-900 text-white' : 'bg-white text-zinc-700 ring-1 ring-zinc-900/[0.06]'}`}
                  >
                    <span
                      className={`flex size-10 items-center justify-center rounded-xl ${active ? 'bg-white/15 text-white' : group.tone}`}
                    >
                      <Icon name={link.icon} />
                    </span>
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

// Only the pages opened every day get a tab; everything else is one tap away under More.
const TABS: NavLink[] = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/users', label: 'Users', icon: 'users' },
  { href: '/billing', label: 'Payments', icon: 'money' },
  // Reels when the Reels page is switched on here; otherwise Errors.
  SOCIAL_ENABLED
    ? { href: '/social', label: 'Reels', icon: 'film' }
    : { href: '/errors', label: 'Errors', icon: 'alert' },
];

const tabClass = (active: boolean) =>
  `flex flex-1 flex-col items-center gap-0.5 rounded-full py-2 text-[10px] font-semibold transition active:scale-95 ${active ? 'bg-white/15 text-white' : 'text-white/55'}`;

/** A floating dock along the bottom of the screen on phones. */
export function BottomTabs({ onMore, moreOpen }: { onMore: () => void; moreOpen: boolean }) {
  const pathname = usePathname();
  const onATab = TABS.some((tab) => isActive(tab.href, pathname));
  return (
    <nav
      aria-label="Quick links"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-30 flex gap-1 rounded-full bg-zinc-950/90 p-1.5 shadow-2xl ring-1 shadow-zinc-950/30 ring-white/10 backdrop-blur-xl md:hidden"
    >
      {TABS.map((tab) => {
        const active = isActive(tab.href, pathname);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={tabClass(active)}
          >
            <Icon name={tab.icon} />
            {tab.label}
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onMore}
        aria-expanded={moreOpen}
        aria-haspopup="dialog"
        className={tabClass(moreOpen || !onATab)}
      >
        <Icon name="grid" />
        More
      </button>
    </nav>
  );
}
