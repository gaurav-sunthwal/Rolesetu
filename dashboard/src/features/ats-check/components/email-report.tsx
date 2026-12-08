'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { emailAtsReport } from '@/features/ats-check/api';
import { errorMessage } from '@/lib/api/client';

// The API's rule for names (it prints them in the email): letters, spaces and . ' -
const schema = z.object({
  email: z.email('Enter a valid email address.'),
  name: z
    .string()
    .trim()
    .max(60, 'Keep it under 60 characters.')
    .regex(/^[\p{L} .'-]*$/u, 'Letters only, please.'),
  tips: z.boolean(),
});
type Values = z.infer<typeof schema>;

/**
 * Signed out: the score sent to an address the visitor types in. Only that address
 * (and name, if given) is kept, never anything from the resume; tips only if ticked.
 */
export function EmailReport({ score }: { score: number }) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', name: '', tips: false },
  });
  const send = useMutation({
    mutationFn: (values: Values) =>
      emailAtsReport({ email: values.email, name: values.name || null, score, tips: values.tips }),
  });
  const { errors } = form.formState;

  if (send.isSuccess) {
    return (
      <section className="bg-card flex items-start gap-3 rounded-2xl border p-6" role="status">
        <MailCheck className="text-primary mt-0.5 size-5 shrink-0" />
        <div>
          <p className="font-medium">Sent to {send.variables.email}</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Not in your inbox in a minute? Look in spam or promotions.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-card rounded-2xl border p-6">
      <h2 className="font-medium">Email me my report</h2>
      <p className="text-muted-foreground mt-1 text-sm">
        Your score and a link back here, to fix it later. We keep only the address you type, never
        your resume.
      </p>
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => send.mutate(values))}
        className="mt-4 grid gap-3 sm:grid-cols-2"
      >
        <div className="grid gap-1.5">
          <Label htmlFor="report-email">Email</Label>
          <Input
            id="report-email"
            type="email"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            {...form.register('email')}
          />
          {errors.email && <p className="text-destructive text-xs">{errors.email.message}</p>}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="report-name">
            Name <span className="text-muted-foreground font-normal">(optional)</span>
          </Label>
          <Input
            id="report-name"
            autoComplete="name"
            aria-invalid={Boolean(errors.name)}
            {...form.register('name')}
          />
          {errors.name && <p className="text-destructive text-xs">{errors.name.message}</p>}
        </div>
        <label className="text-muted-foreground flex items-start gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            className="accent-primary mt-0.5 size-4"
            {...form.register('tips')}
          />
          Also send me resume and job-search tips. Unsubscribe any time.
        </label>
        {send.isError && (
          <p role="alert" className="text-destructive text-sm sm:col-span-2">
            {errorMessage(send.error)}
          </p>
        )}
        <Button type="submit" disabled={send.isPending} className="sm:w-fit">
          {send.isPending ? 'Sending…' : 'Email my report'}
        </Button>
      </form>
    </section>
  );
}
