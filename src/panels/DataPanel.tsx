import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useSession } from '@/lib/auth-client';
import { useTRPC } from '@/lib/trpc';

export function DataPanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');

  const { data: session } = useSession();
  const health = useQuery(trpc.health.queryOptions());
  const notes = useQuery({
    ...trpc.notes.list.queryOptions(),
    enabled: Boolean(session),
  });
  const createNote = useMutation(
    trpc.notes.create.mutationOptions({
      onSuccess: async () => {
        setDraft('');
        await queryClient.invalidateQueries(trpc.notes.list.queryFilter());
      },
    }),
  );
  const deleteNote = useMutation(
    trpc.notes.delete.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(trpc.notes.list.queryFilter());
      },
    }),
  );

  const offline = health.isError;

  return (
    <div className="h-full overflow-auto bg-background p-4 text-foreground">
      <Card className="mx-auto max-w-2xl">
        <CardHeader>
          <CardTitle>{t('apiStatus')} · tRPC</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p className="text-sm text-muted-foreground">
            {offline
              ? t('apiOffline')
              : health.data
                ? `API ok · database: ${health.data.database}`
                : t('checking')}
          </p>
          {!session ? (
            <p className="text-sm text-muted-foreground">
              Sign in (top right) to see and add your notes. Notes are private to your account.
            </p>
          ) : null}
          <div className="flex gap-2">
            <Input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && draft.trim()) createNote.mutate({ body: draft });
              }}
              placeholder={t('notePlaceholder')}
            />
            <Button
              onClick={() => createNote.mutate({ body: draft })}
              disabled={offline || !session || !draft.trim() || createNote.isPending}
            >
              {t('addNote')}
            </Button>
          </div>
          {!notes.data || notes.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('noNotes')}</p>
          ) : (
            <ul className="grid gap-2">
              {notes.data.map((note) => (
                <li
                  key={note.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
                >
                  <span>
                    {note.body}
                    <span className="ml-2 text-xs text-muted-foreground">
                      {new Date(note.createdAt).toLocaleString()}
                    </span>
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Delete note"
                    onClick={() => deleteNote.mutate({ id: note.id })}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
