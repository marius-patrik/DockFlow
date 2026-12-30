import { toast } from '@dockflow/lib/components/ui/toast';
import type { Translate } from './refs-types';

export function requestFailed(t: Translate) {
  return (error: unknown) =>
    toast.add({
      title: t('repository.refs.requestFailed'),
      description: error instanceof Error ? error.message : String(error),
    });
}
