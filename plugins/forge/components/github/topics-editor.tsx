import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { useTRPC } from '@/lib/trpc';
import { splitRepo } from './split-repo';

/** Topics editor button + dialog for the repository header. */
export function TopicsEditor({ fullName, topics }: { fullName: string; topics: string[] }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const update = useMutation(
    trpc.integrations.githubUpdateTopics.mutationOptions({
      onSuccess: () => {
        setOpen(false);
        fireAndForget(
          'refresh GitHub queries after updating topics',
          queryClient.invalidateQueries(trpc.integrations.pathFilter()),
        );
        toast.add({ title: t('repository.socialPage.topicsUpdated') });
      },
      onError: (error) =>
        toast.add({
          title: t('repository.socialPage.topicsUpdateFailed'),
          description: error.message,
        }),
    }),
  );
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        className="h-6 px-1.5 text-xs"
        onClick={() => {
          setDraft(topics.join(', '));
          setOpen(true);
        }}
      >
        <Pencil className="size-3" /> {t('repository.socialPage.topics')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('repository.socialPage.topicsFor', { name: fullName })}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="topic-one, topic-two"
            />
            <p className="text-xs text-muted-foreground">{t('repository.socialPage.topicsHint')}</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button
              disabled={update.isPending}
              onClick={() =>
                update.mutate({
                  ...splitRepo(fullName),
                  topics: draft
                    .split(',')
                    .map((topic) => topic.trim())
                    .filter(Boolean),
                })
              }
            >
              {t('repository.socialPage.saveTopics')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
