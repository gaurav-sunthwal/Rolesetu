'use client';

import { useQueryClient } from '@tanstack/react-query';
import { signOut } from 'firebase/auth';
import { Loader2, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { SectionCard } from '@/components/app/section-card';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { clearExtensionKey } from '@/features/settings/extension-bridge';
import { useDeleteAccount } from '@/features/settings/hooks';
import { errorMessage } from '@/lib/api/client';
import { useAuth } from '@/lib/auth-context';
import { firebaseAuth } from '@/lib/firebase';

/** Deletes the account for good, after the person types their email address. */
export function DeleteAccountCard() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const email = user?.email ?? '';
  const remove = useDeleteAccount();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const matches = email !== '' && typed.trim().toLowerCase() === email.toLowerCase();

  function confirm() {
    remove.mutate(typed.trim(), {
      onSuccess: async () => {
        // The extension's key died with the account: tell this browser's copy to forget it.
        await clearExtensionKey().catch(() => undefined);
        await signOut(firebaseAuth).catch(() => undefined);
        queryClient.clear();
        toast.success('Your account and everything in it have been deleted.');
        router.replace('/');
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  }

  return (
    <SectionCard
      title="Delete account"
      description="Removes your profile, resumes, applications, saved answers, job checks and Gmail connection for good. Payment records are kept for tax, without your name or email."
    >
      <Button variant="destructive" onClick={() => setOpen(true)}>
        <Trash2 />
        Delete my account
      </Button>

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (remove.isPending) return;
          setOpen(next);
          if (!next) setTyped('');
        }}
      >
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              This cannot be undone. Any autopay is cancelled first. Download your data from “Your
              data” above if you want a copy.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <form
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (matches && !remove.isPending) confirm();
            }}
          >
            <Label htmlFor="confirm-email">
              Type <span className="font-semibold">{email}</span> to confirm
            </Label>
            <Input
              id="confirm-email"
              type="email"
              autoComplete="off"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              disabled={remove.isPending}
            />
            <AlertDialogFooter className="mt-3">
              <AlertDialogCancel type="button" disabled={remove.isPending}>
                Cancel
              </AlertDialogCancel>
              <Button type="submit" variant="destructive" disabled={!matches || remove.isPending}>
                {remove.isPending ? (
                  <Loader2 className="animate-spin motion-reduce:animate-none" />
                ) : null}
                {remove.isPending ? 'Deleting…' : 'Delete for good'}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </SectionCard>
  );
}
