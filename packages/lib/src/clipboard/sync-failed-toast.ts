import { toast } from '../components/ui/toast';

/** Explanation shown when an optimistic clipboard change rolls back. */
export function syncFailedToast(action: string) {
  toast.add({
    type: 'error',
    title: `Couldn't ${action} on the server`,
    description:
      'Your change was undone here so this device matches your account. Check your connection and try again.',
  });
}
