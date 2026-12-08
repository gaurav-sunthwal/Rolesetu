import { AnnotatedResume } from '@/features/ats-check/components/annotated-resume';
import { AtsForm } from '@/features/ats-check/components/ats-checker';

/**
 * The landing page's main action: upload a resume for a free ATS check, no
 * sign-in. Beside it, a resume page marked up the way the report marks it.
 * The report opens on its own page.
 */
export function HeroAtsCheck({ children }: { children: React.ReactNode }) {
  // The single phone column may shrink; otherwise a long line widens the hero.
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
      <div className="animate-in fade-in slide-in-from-bottom-2 fill-mode-both text-center duration-500 motion-reduce:animate-none lg:text-left">
        <AtsForm idPrefix="hero-ats" variant="inline">
          {children}
        </AtsForm>
      </div>
      <div className="animate-in fade-in slide-in-from-bottom-3 fill-mode-both px-2 delay-150 duration-500 motion-reduce:animate-none sm:px-24 lg:px-16">
        <AnnotatedResume className="lg:rotate-1" />
      </div>
    </div>
  );
}
