import { Laptop, Smartphone } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

import icon from '@/app/icon.png';
import { Display } from '@/components/brand/primitives';
import { LiquidTexture } from '@/components/brand/liquid-texture';
import { AddToChrome } from '@/components/landing/add-to-chrome';
import { AutofillDemo } from '@/components/landing/autofill-demo';
import { EXTENSION_VIDEO } from '@/components/landing/extension-section';
import { ExtensionTour } from '@/components/landing/extension-tour';
import { FaqList } from '@/components/landing/faq';
import { FreshJobsDemo } from '@/components/landing/fresh-jobs-demo';
import { LandingCta } from '@/components/landing/landing-cta';
import { GUTTER, RAILS } from '@/components/landing/public-page';
import { Reveal } from '@/components/landing/reveal';
import { SendToLaptop } from '@/components/landing/send-to-laptop';
import { SiteFooter } from '@/components/landing/site-footer';
import { SiteHeader } from '@/components/landing/site-header';
import { VideoPlayer } from '@/components/landing/video-player';
import { Button } from '@/components/ui/button';
import { ATS_CHECKER_PATH, type Faq, featurePath } from '@/content/marketing';
import { CREDITS } from '@/content/pricing';
import { StartPageTracker } from '@/features/start-page/track';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Start with the Rolesetu Chrome extension',
  description:
    'Fill job application forms in one click, see your match score beside Apply, and get fresh jobs every morning. Free to start.',
  alternates: { canonical: '/start' },
  // Where ads land. The extension's feature page is the one search should show.
  robots: { index: false, follow: true },
};

// As it is listed on the Chrome Web Store (extension/wxt.config.ts).
const EXTENSION_NAME = 'Rolesetu – Job Match Score, Resume Checker & Autofill';

type Feature = { name: string; body: string; href: string };

const ON_LAPTOP: Feature[] = [
  {
    name: 'Autofill',
    body: 'Fills name, contact, work history, education and saved answers like notice period. A new answer you type is remembered for the next form.',
    href: featurePath('autofill-job-applications'),
  },
  {
    name: 'Write with AI',
    body: `Drafts answers to questions like “Why this company?” from your own profile. ${CREDITS.free} AI credits a month are free.`,
    href: featurePath('autofill-job-applications'),
  },
  {
    name: 'Match score beside Apply',
    body: 'Shows how well you fit on LinkedIn, Naukri, Indeed and most company career pages, before you spend time applying.',
    href: featurePath('job-search-extension'),
  },
  {
    name: 'Application tracker',
    body: 'Saves the job when you press Apply, so you always know where you applied.',
    href: featurePath('job-application-tracker'),
  },
];

const ANYWHERE: Feature[] = [
  {
    name: 'Fresh jobs every morning',
    body: 'Jobs in India from companies’ own career sites, posted in the last 7 days. You apply on the company’s page.',
    href: '/jobs',
  },
  {
    name: 'ATS score',
    body: 'A score out of 100 from your resume alone, with the exact lines to fix. No sign-in needed.',
    href: ATS_CHECKER_PATH,
  },
  {
    name: 'Resume match',
    body: 'Paste any job link to see each skill marked strong, partial or missing.',
    href: featurePath('job-match-score'),
  },
  {
    name: 'Resume editor',
    body: 'Edit any line of your own PDF, or ask the AI to. Your fonts and layout stay the same.',
    href: featurePath('resume-editor'),
  },
];

const FAQS: Faq[] = [
  {
    question: 'Is it free?',
    answer: `Yes. Autofill, match scores, fresh jobs and the tracker are free with no time limit, plus ${CREDITS.free} AI credits a month. Pro only adds more AI credits.`,
  },
  {
    question: 'Will it apply to jobs without asking me?',
    answer:
      'No. Rolesetu fills the form and stops. It never presses Submit and never replaces anything you typed.',
  },
  {
    question: 'Can I use it on my phone?',
    answer:
      'You can make your account, browse fresh jobs and check your resume on your phone. The extension, which does the autofill, needs Chrome, Edge or Brave on a laptop or computer.',
  },
  {
    question: 'Why does the extension ask for access to every website?',
    answer:
      'A job can be posted on any company’s own website. The extension sends nothing from a page unless it has found a job there.',
  },
];

/** The blue panel always holds the product at work, never decoration on its own. */
function ProductPanel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'relative isolate overflow-hidden rounded-3xl bg-[oklch(0.46_0.2_263)] p-3 sm:p-8',
        className,
      )}
    >
      <LiquidTexture className="-z-10 opacity-25" />
      {children}
    </div>
  );
}

function FeatureList({ features }: { features: Feature[] }) {
  return (
    <ul className="mt-6 divide-y border-y">
      {features.map((feature, index) => (
        <Reveal as="li" key={feature.name} delay={index * 70} className="py-5">
          <h4 className="text-lg font-medium tracking-tight">
            <Link
              href={feature.href}
              className="hover:text-primary focus-visible:ring-ring/60 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2"
            >
              {feature.name}
            </Link>
          </h4>
          <p className="text-muted-foreground mt-1 text-pretty">{feature.body}</p>
        </Reveal>
      ))}
    </ul>
  );
}

/** The main button on a phone; second to Add to Chrome where that works. */
function LatestJobs() {
  return (
    <Button
      nativeButton={false}
      render={<Link href="/jobs" />}
      className="lg:border-border lg:bg-background lg:text-foreground lg:hover:bg-muted h-12 px-6 text-base"
    >
      Check the latest jobs
    </Button>
  );
}

/** A phone cannot install the extension, so small screens get its link sent on instead. */
function GetExtension() {
  return (
    <>
      <AddToChrome className="hidden rounded-full lg:inline-flex" />
      <SendToLaptop className="h-12 px-6 text-base lg:hidden" />
    </>
  );
}

function Step({
  number,
  title,
  body,
  children,
}: {
  number: number;
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-col border-t pt-6">
      <h3 className="flex items-baseline gap-3 text-xl font-medium tracking-tight">
        <span className="text-primary tabular-nums">{number}</span>
        {title}
      </h3>
      <p className="text-muted-foreground mt-2 mb-6 text-pretty">{body}</p>
      <div className="mt-auto">{children}</div>
    </li>
  );
}

export default function StartPage() {
  return (
    <div className="bg-background text-foreground flex min-h-svh flex-col overflow-x-clip">
      <StartPageTracker />
      <SiteHeader />

      <main className="flex-1">
        <div className={RAILS}>
          <section
            className={cn(
              GUTTER,
              'grid items-center gap-6 pt-5 pb-16 sm:pt-14 sm:pb-24 lg:grid-cols-[4fr_6fr] lg:gap-12',
            )}
          >
            <div>
              <div className="flex items-center gap-3">
                <Image src={icon} alt="" className="size-11 shrink-0 rounded-xl" priority />
                <p className="text-sm leading-snug">
                  <span className="block font-medium text-balance">{EXTENSION_NAME}</span>
                  <span className="text-muted-foreground">Free Chrome extension</span>
                </p>
              </div>
              <Display
                as="h1"
                className="mt-6 text-[2.5rem] leading-[1.06] sm:text-[3.25rem] sm:leading-[1.06]"
              >
                Stop typing the same job form again
              </Display>
              <p className="text-muted-foreground mt-5 max-w-md text-lg text-pretty">
                Add your details once. Rolesetu fills the next form in one click, and brings you
                fresh jobs every morning.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <AddToChrome className="hidden rounded-full lg:inline-flex" />
                <LatestJobs />
                <SendToLaptop className="h-12 px-6 text-base lg:hidden" />
              </div>
            </div>
            <VideoPlayer
              videoId={EXTENSION_VIDEO.id}
              title={EXTENSION_VIDEO.title}
              autoPlay
              className="order-first lg:order-last"
            />
          </section>

          <section
            data-track-section="Try autofill"
            className={cn(GUTTER, 'border-t border-dashed py-16 sm:py-24')}
          >
            <div className="grid items-center gap-10 lg:grid-cols-[5fr_6fr] lg:gap-14">
              <div>
                <Display>Try autofill here</Display>
                <p className="text-muted-foreground mt-5 max-w-md text-lg text-pretty">
                  This is a sample form. Watch it fill, then start again and press the buttons
                  yourself. On a real job page, the extension does the same with your details.
                </p>
              </div>
              <ProductPanel>
                <AutofillDemo />
              </ProductPanel>
            </div>
          </section>

          <section
            data-track-section="Screenshots"
            className={cn(GUTTER, 'border-t border-dashed py-16 sm:py-24')}
          >
            <Display className="mb-12 max-w-2xl lg:mb-0">From job page to filled form</Display>
            <ExtensionTour />
          </section>

          <section
            data-track-section="Fresh jobs"
            className={cn(GUTTER, 'border-t border-dashed py-16 sm:py-24')}
          >
            <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
              <div>
                <Display>Fresh jobs, every morning</Display>
                <p className="text-muted-foreground mt-5 mb-8 max-w-md text-lg text-pretty">
                  We read companies’ own career sites each morning and keep only jobs in India
                  posted in the last 7 days. You apply on the company’s page.
                </p>
                <LatestJobs />
              </div>
              <Reveal>
                <ProductPanel>
                  <FreshJobsDemo />
                </ProductPanel>
              </Reveal>
            </div>
          </section>

          <section
            data-track-section="All features"
            id="features"
            className={cn(GUTTER, 'border-t border-dashed py-16 sm:py-24')}
          >
            <Display>Everything you get</Display>
            <div className="mt-12 grid gap-14 lg:grid-cols-2">
              <div>
                <h3 className="flex items-center gap-3 text-xl font-medium tracking-tight">
                  <Laptop aria-hidden className="text-primary size-6" />
                  On your laptop, inside Chrome
                </h3>
                <FeatureList features={ON_LAPTOP} />
              </div>
              <div>
                <h3 className="flex items-center gap-3 text-xl font-medium tracking-tight">
                  <Smartphone aria-hidden className="text-primary size-6" />
                  On any device, phone included
                </h3>
                <FeatureList features={ANYWHERE} />
              </div>
            </div>
          </section>

          <section
            data-track-section="Three steps"
            id="how"
            className={cn(GUTTER, 'border-t border-dashed py-16 sm:py-24')}
          >
            <Display>Start in three steps</Display>
            <ol className="mt-10 grid gap-10 lg:grid-cols-3">
              <Step
                number={1}
                title="Make your free account"
                body="Upload your resume and your profile is filled in from it. A phone is fine for this."
              >
                <LandingCta />
              </Step>
              <Step
                number={2}
                title="Add the extension"
                body="On your laptop, add Rolesetu to Chrome, then open it once while you are signed in."
              >
                <GetExtension />
              </Step>
              <Step
                number={3}
                title="Open a job and press Autofill"
                body="Check the filled fields, then press Submit yourself. The job is saved to your tracker."
              >
                <Link
                  href="/jobs"
                  className="text-primary focus-visible:ring-ring/60 inline-flex h-12 items-center rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2"
                >
                  See this week’s jobs
                </Link>
              </Step>
            </ol>
          </section>

          <section
            data-track-section="Questions"
            className={cn(
              GUTTER,
              'grid gap-8 border-t border-dashed py-16 sm:py-24 lg:grid-cols-[2fr_3fr] lg:gap-14',
            )}
          >
            <Display>Before you start</Display>
            <FaqList faqs={FAQS} />
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
