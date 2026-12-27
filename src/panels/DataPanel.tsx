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
  const integrations = useQuery({
    ...trpc.integrations.status.queryOptions(),
    enabled: Boolean(session),
  });
  const linked = new Set(integrations.data?.map((account) => account.providerId));
  const githubRepos = useQuery({
    ...trpc.integrations.githubRepos.queryOptions(),
    enabled: Boolean(session) && linked.has('github'),
  });
  const driveFiles = useQuery({
    ...trpc.integrations.googleDriveFiles.queryOptions(),
    enabled: Boolean(session) && linked.has('google'),
  });
  const calendarEvents = useQuery({
    ...trpc.integrations.googleCalendarEvents.queryOptions(),
    enabled: Boolean(session) && linked.has('google'),
  });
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
          {session ? (
            <div className="grid gap-3 border-t border-border pt-4">
              <p className="text-sm font-medium">Connected services</p>
              {!integrations.data || integrations.data.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No GitHub/Google/Apple account linked yet. Use the account menu (top right) to
                  link one.
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Linked: {integrations.data.map((account) => account.providerId).join(', ')}
                </p>
              )}
              {githubRepos.data ? (
                <div className="grid gap-1">
                  <p className="text-sm font-medium">GitHub — recent repositories</p>
                  {githubRepos.data.map((repo) => (
                    <a
                      key={repo.id}
                      href={repo.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm text-primary hover:underline"
                    >
                      {repo.fullName}
                      {repo.private ? ' (private)' : ''}
                    </a>
                  ))}
                </div>
              ) : null}
              {driveFiles.data ? (
                <div className="grid gap-1">
                  <p className="text-sm font-medium">Google Drive — recent files</p>
                  {driveFiles.data.map((file) => (
                    <p key={file.id} className="text-sm">
                      {file.name}
                    </p>
                  ))}
                </div>
              ) : null}
              {calendarEvents.data ? (
                <div className="grid gap-1">
                  <p className="text-sm font-medium">Google Calendar — upcoming</p>
                  {calendarEvents.data.map((event) => (
                    <p key={event.id} className="text-sm">
                      {event.summary}
                      {event.start ? (
                        <span className="ml-2 text-xs text-muted-foreground">
                          {new Date(event.start).toLocaleString()}
                        </span>
                      ) : null}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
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
