'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';

// The Chrome Web Store screenshots (extension/store/screenshots), in the order a person meets them.
// `focus`: the side of the picture a phone shows, where a whole laptop screen would be too small to read.
const SCENES = [
  {
    src: '/extension/score.png',
    alt: 'A job page with a Rolesetu badge beside the Apply button: 68% match, worth a shot',
    focus: 'object-[8%_0%]',
    title: 'Open a job, see your score',
    body: 'Your match appears beside the Apply button on LinkedIn, Naukri, Indeed and most company career pages.',
  },
  {
    src: '/extension/skills.png',
    alt: 'The Rolesetu side panel: score 68, experience met, and each required skill marked strong or missing',
    focus: 'object-[100%_0%]',
    title: 'Click it to see why',
    body: 'Every skill the job asks for is checked against your resume, so you know what is missing before you apply.',
  },
  {
    src: '/extension/offer.png',
    alt: 'An empty application form with a Rolesetu card offering to autofill 12 fields',
    focus: 'object-[0%_100%]',
    title: 'Reach the form, press Autofill',
    body: 'Rolesetu notices the form and offers to fill it from the details you saved once.',
  },
  {
    src: '/extension/filled.png',
    alt: 'The same form with 12 fields filled and outlined in blue, waiting to be checked',
    focus: 'object-[0%_100%]',
    title: 'Check it, then submit',
    body: 'Filled fields are outlined in blue. Submit is always your click, never ours.',
  },
] as const;

const FRAME = 'overflow-hidden rounded-2xl border bg-white shadow-2xl shadow-black/20';

/**
 * Real screens of the extension. On a wide screen the picture stays in view and
 * changes as each step is scrolled to; on a phone every step carries its own.
 */
export function ExtensionTour() {
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(items.current.indexOf(entry.target as HTMLLIElement));
        }
      },
      // A thin band across the middle of the screen: one step is in it at a time.
      { rootMargin: '-50% 0px -50% 0px' },
    );
    for (const item of items.current) if (item) observer.observe(item);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="grid gap-x-14 lg:grid-cols-[4fr_7fr]">
      <ol className="space-y-14 lg:space-y-0">
        {SCENES.map((scene, index) => (
          <li
            key={scene.src}
            ref={(element) => {
              items.current[index] = element;
            }}
            className={cn(
              'transition-opacity duration-500 motion-reduce:transition-none lg:flex lg:min-h-[60vh] lg:flex-col lg:justify-center',
              index !== active && 'lg:opacity-35',
            )}
          >
            <h3 className="text-2xl font-medium tracking-tight">{scene.title}</h3>
            <p className="text-muted-foreground mt-2 text-lg text-pretty">{scene.body}</p>
            <div className={cn(FRAME, 'relative mt-5 aspect-[4/5] sm:aspect-[8/5] lg:hidden')}>
              <Image
                src={scene.src}
                alt={scene.alt}
                fill
                sizes="(min-width: 640px) 100vw, 200vw"
                className={cn('object-cover', scene.focus)}
              />
            </div>
          </li>
        ))}
      </ol>

      <div className="hidden lg:block">
        <div className="sticky top-24 flex h-[calc(100svh-8rem)] items-center">
          <div className={cn(FRAME, 'relative aspect-[8/5] w-full')}>
            {SCENES.map((scene, index) => (
              <Image
                key={scene.src}
                src={scene.src}
                alt={index === active ? scene.alt : ''}
                fill
                sizes="(min-width: 1024px) 640px, 1px"
                className={cn(
                  'object-cover transition-[opacity,scale] duration-700 ease-out motion-reduce:transition-none',
                  index === active ? 'opacity-100' : 'scale-[1.04] opacity-0',
                )}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
