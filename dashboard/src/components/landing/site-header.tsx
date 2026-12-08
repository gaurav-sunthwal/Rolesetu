import Link from 'next/link';

import { LandingCta, LandingLoginLink } from '@/components/landing/landing-cta';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Logo } from '@/components/logo';
import { publishedPosts } from '@/content/blog';
import { ATS_CHECKER_PATH } from '@/content/marketing';
import { cn } from '@/lib/utils';

// Addressed from the root, so the same menu works on every public page.
// `wide`: only where there is room for it; the footer lists every link.
export const NAV_LINKS: { href: string; label: string; wide?: boolean }[] = [
  { href: ATS_CHECKER_PATH, label: 'ATS checker' },
  { href: '/#fresh-jobs', label: 'Fresh jobs' },
  { href: '/#editor', label: 'Resume editor' },
  { href: '/#extension', label: 'Extension', wide: true },
  { href: '/#features', label: 'Features' },
  { href: '/#pricing', label: 'Pricing' },
  { href: '/faq', label: 'FAQ', wide: true },
  ...(publishedPosts().length ? [{ href: '/blog', label: 'Blog', wide: true }] : []),
];

export function SiteHeader() {
  return (
    <header className="header-edge bg-background/85 sticky top-0 z-40 border-b border-transparent backdrop-blur-lg">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center px-5">
        <Link href="/" aria-label="Rolesetu home">
          <Logo />
        </Link>
        <nav
          aria-label="Main"
          className="hidden flex-1 items-center justify-center gap-6 px-6 text-sm font-medium whitespace-nowrap lg:flex xl:gap-8"
        >
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                'text-foreground/70 hover:text-foreground transition-colors',
                link.wide && 'hidden xl:inline',
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <ThemeToggle />
          <LandingLoginLink />
          <LandingCta size="nav" />
        </div>
      </div>
    </header>
  );
}
