import { toast } from '@dockflow/lib/components/ui/toast';

export function mutationToast<T>(label: string, invalidate: () => Promise<unknown>) {
  return {
    onSuccess: async (_data: T) => {
      toast.add({ title: label });
      await invalidate();
    },
    onError: (error: { message: string }) =>
      toast.add({ title: `${label} failed`, description: error.message }),
  };
}
