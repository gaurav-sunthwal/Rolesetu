'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Laptop, MailCheck, Share2 } from 'lucide-react';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { startSource, trackStart } from '@/features/start-page/track';
import { api, errorMessage } from '@/lib/api/client';
import { SITE } from '@/lib/site';

const URL = SITE.chromeExtensionUrl;

const schema = z.object({ email: z.email('Enter a valid email address.') });
type Values = z.infer<typeof schema>;

async function share() {
  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Rolesetu Chrome extension',
        text: 'Open this on your laptop in Chrome to add Rolesetu.',
        url: URL,
      });
      trackStart('share_link');
      return;
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  // Instagram's and Facebook's own browsers often have no share sheet.
  try {
    await navigator.clipboard.writeText(URL);
    trackStart('copy_link');
    toast.success('Link copied. Send it to yourself and open it in Chrome on your laptop.');
  } catch {
    toast.error(`We couldn't copy the link. On your laptop, open ${SITE.url}/start instead.`);
  }
}

function EmailForm() {
  const id = useId();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '' } });
  const send = useMutation({
    mutationFn: ({ email }: Values) =>
      api.post('/public/start-page/email-link', { email, source: startSource() }),
  });
  const problem =
    form.formState.errors.email?.message ?? (send.isError ? errorMessage(send.error) : null);

  if (send.isSuccess) {
    return (
      <div role="status" className="flex items-start gap-3">
        <MailCheck aria-hidden className="text-primary mt-0.5 size-5 shrink-0" />
        <div className="min-w-0">
          <p className="text-base font-medium break-words">On its way to {send.variables.email}</p>
          <p className="text-muted-foreground mt-1">
            Open it on your laptop. Not there in a minute? Look in spam or promotions.
          </p>
          <button
            type="button"
            onClick={() => send.reset()}
            className="text-primary focus-visible:ring-ring/60 mt-1 inline-flex h-11 items-center rounded-sm font-medium outline-none hover:underline focus-visible:ring-2"
          >
            Use a different email
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => send.mutate(values))}
      className="grid gap-2"
    >
      <Label htmlFor={id}>Your email</Label>
      <Input
        id={id}
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="you@example.com"
        aria-invalid={Boolean(problem)}
        aria-describedby={`${id}-note`}
        className="h-12 text-base"
        {...form.register('email')}
      />
      <p
        id={`${id}-note`}
        role={problem ? 'alert' : undefined}
        className={problem ? 'text-destructive' : 'text-muted-foreground'}
      >
        {problem ?? 'We send this one email and nothing else.'}
      </p>
      <Button type="submit" disabled={send.isPending} className="mt-1 h-12 text-base">
        {send.isPending ? 'Sending…' : 'Email me the link'}
      </Button>
    </form>
  );
}

/** For phones, which cannot install the extension: gets its link to the person's laptop. */
export function SendToLaptop({ className }: { className?: string }) {
  return (
    <Dialog>
      <DialogTrigger
        data-track="email_open"
        render={<Button variant="outline" className={className} />}
      >
        <Laptop aria-hidden />
        Send extension to my laptop
      </DialogTrigger>
      <DialogContent className="gap-5 p-5">
        <DialogHeader className="pr-8">
          <DialogTitle className="text-lg leading-tight">Get the link on your laptop</DialogTitle>
          <DialogDescription>
            The extension works in Chrome on a laptop. Email yourself the link and open it there.
          </DialogDescription>
        </DialogHeader>
        <EmailForm />
        <Button variant="ghost" onClick={() => void share()} className="h-11">
          <Share2 aria-hidden />
          Share or copy the link instead
        </Button>
      </DialogContent>
    </Dialog>
  );
}
