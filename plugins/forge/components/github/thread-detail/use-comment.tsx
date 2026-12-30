import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

export function useComment() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.integrations.githubComment.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({ title: t('repository.couldNotPostComment'), description: error.message }),
    }),
  );
}
