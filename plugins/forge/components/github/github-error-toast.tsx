import { toast } from '@dockflow/lib/components/ui/toast';

/** Standard mutation error toast: `onError: githubErrorToast('Could not …')`. */
export function githubErrorToast(title: string): (error: { message: string }) => void {
  return (error) => toast.add({ title, description: error.message });
}
