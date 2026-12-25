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
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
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
  database:
    'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3m0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
} as const;

type IconName = keyof typeof ICONS;
type NavLink = { href: string; label: string; icon: IconName };
type NavGroup = { title: string; links: NavLink[] };

export function Icon({ name, className = 'size-[18px]' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

// Every page, grouped by the question it answers.
const GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    links: [
      { href: '/', label: 'Dashboard', icon: 'home' },
      { href: '/activity', label: 'Activity', icon: 'chart' },
      { href: '/leaderboard', label: 'Leaderboard', icon: 'trophy' },
    ],
  },
  {
    title: 'People',
    links: [
      { href: '/users', label: 'Users', icon: 'users' },
      { href: '/unusual-activity', label: 'Unusual activity', icon: 'shield' },
      { href: '/waitlist', label: 'Waiting list', icon: 'clock' },
      { href: '/job-alerts', label: 'Job email', icon: 'mail' },
    ],
  },
  {
    title: 'Money',
    links: [
      { href: '/billing', label: 'Payments', icon: 'money' },
      { href: '/payment-funnel', label: 'Payment funnel', icon: 'funnel' },
    ],
  },
  {
    title: 'Product',
    links: [
      { href: '/job-checks', label: 'Job checks', icon: 'search' },
      { href: '/ats-uploads', label: 'ATS uploads', icon: 'book' },
      { href: '/applications', label: 'Applications', icon: 'briefcase' },
      { href: '/previews', label: 'Landing previews', icon: 'eye' },
      { href: '/paid-reads', label: 'Paid page reads', icon: 'coin' },
    ],
  },
  {
    title: 'Extension',
    links: [
      { href: '/extension-usage', label: 'Extension usage', icon: 'puzzle' },
      { href: '/extension-installs', label: 'Installs', icon: 'download' },
    ],
  },
  {
    title: 'Growth',
    links: [
      { href: '/traffic', label: 'Traffic', icon: 'trend' },
      { href: '/start-page', label: 'Start page (ads)', icon: 'megaphone' },
      { href: '/analytics', label: 'Product analytics', icon: 'chart' },
      { href: '/search', label: 'Google & Bing', icon: 'search' },
      { href: '/features', label: 'Features', icon: 'chart' },
      ...(SOCIAL_ENABLED ? [{ href: '/social', label: 'Reels', icon: 'film' as const }] : []),
      { href: '/marketing', label: 'Reddit', icon: 'megaphone' },
    ],
  },
  {
    title: 'System',
    links: [
      { href: '/ai-calls', label: 'AI calls', icon: 'sparkles' },
      { href: '/errors', label: 'Errors', icon: 'alert' },
      { href: '/database', label: 'Database', icon: 'database' },
      { href: '/email', label: 'Email', icon: 'mail' },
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
    <nav className="space-y-6" aria-label="Admin">
      {SHOWN_GROUPS.map((group) => (
        <div key={group.title}>
          <p className="text-ink-3 px-2 pb-2 text-xs">{group.title}</p>
          <ul className="space-y-0.5">
            {group.links.map((link) => {
              const active = isActive(link.href, pathname);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex h-8 items-center gap-2.5 rounded-lg px-2 text-sm transition-colors duration-150 ${active ? 'bg-card text-ink ring-line font-medium shadow-[0_1px_2px_rgb(0_0_0/0.05)] ring-1' : 'text-ink-2 hover:bg-raised hover:text-ink'}`}
                  >
                    <Icon
                      name={link.icon}
                      className={`size-4 shrink-0 ${active ? 'text-ink' : 'text-ink-3'}`}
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

/** The phone "More" sheet: every page, grouped, two to a row. */
export function NavGrid({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="space-y-6" aria-label="All pages">
      {SHOWN_GROUPS.map((group) => (
        <div key={group.title}>
          <p className="text-ink-3 px-1 pb-2 text-xs">{group.title}</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {group.links.map((link) => {
              const active = isActive(link.href, pathname);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={`flex h-11 items-center gap-2.5 rounded-[10px] px-3 text-sm transition-[background-color,transform] duration-150 active:scale-[0.98] ${active ? 'bg-ink font-medium text-white' : 'bg-card text-ink ring-line ring-1'}`}
                  >
                    <Icon
                      name={link.icon}
                      className={`size-4 shrink-0 ${active ? 'text-white' : 'text-ink-3'}`}
                    />
                    <span className="min-w-0 truncate">{link.label}</span>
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
  // Reels when the Reels page is switched on here; otherwise the Reddit posts.
  SOCIAL_ENABLED
    ? { href: '/social', label: 'Reels', icon: 'film' }
    : { href: '/marketing', label: 'Reddit', icon: 'megaphone' },
];

const tabClass = (active: boolean) =>
  `relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] transition-[color,transform] duration-150 active:scale-95 ${active ? 'font-medium text-ink' : 'text-ink-3'}`;

/** The bar along the bottom of the screen on phones. The open page gets a short accent rule. */
export function BottomTabs({ onMore, moreOpen }: { onMore: () => void; moreOpen: boolean }) {
  const pathname = usePathname();
  const openTab = TABS.findIndex((tab) => isActive(tab.href, pathname));
  const more = moreOpen || openTab === -1;
  return (
    <nav
      aria-label="Quick links"
      className="border-line bg-card fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="relative mx-auto flex h-14 max-w-xl">
        {/* One marker that slides to the open tab. */}
        <span
          aria-hidden
          className="absolute top-0 left-0 flex w-1/5 justify-center transition-transform duration-300 ease-out"
          style={{ transform: `translateX(${(more ? TABS.length : openTab) * 100}%)` }}
        >
          <span className="bg-accent h-0.5 w-8 rounded-b" />
        </span>
        {TABS.map((tab) => {
          const active = isActive(tab.href, pathname) && !moreOpen;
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
          className={tabClass(more)}
        >
          <Icon name="grid" />
          More
        </button>
      </div>
    </nav>
  );
}
