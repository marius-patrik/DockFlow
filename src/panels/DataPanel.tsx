import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface Note {
  id: number;
  body: string;
  createdAt: string;
}

interface Health {
  ok: boolean;
  database: 'connected' | 'not-configured' | 'unreachable';
}

export function DataPanel() {
  const { t } = useTranslation();
  const [health, setHealth] = useState<Health | null>(null);
  const [offline, setOffline] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [draft, setDraft] = useState('');

  const refresh = useCallback(async () => {
    try {
      const healthResponse = await fetch('/api/health');
      if (!healthResponse.ok) throw new Error('health check failed');
      setHealth((await healthResponse.json()) as Health);
      setOffline(false);
      const notesResponse = await fetch('/api/notes');
      if (notesResponse.ok) setNotes((await notesResponse.json()) as Note[]);
    } catch {
      setOffline(true);
      setHealth(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addNote = async () => {
    const body = draft.trim();
    if (!body) return;
    const response = await fetch('/api/notes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ body }),
    });
    if (response.ok) {
      setDraft('');
      await refresh();
    }
  };

  return (
    <div className="h-full overflow-auto bg-background p-4 text-foreground">
      <Card className="mx-auto max-w-2xl">
        <CardHeader>
          <CardTitle>{t('apiStatus')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p className="text-sm text-muted-foreground">
            {offline
              ? t('apiOffline')
              : health
                ? `API ok · database: ${health.database}`
                : t('checking')}
          </p>
          <div className="flex gap-2">
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void addNote();
              }}
              placeholder={t('notePlaceholder')}
              className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button onClick={() => void addNote()} disabled={offline || !draft.trim()}>
              {t('addNote')}
            </Button>
          </div>
          {notes.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('noNotes')}</p>
          ) : (
            <ul className="grid gap-2">
              {notes.map((note) => (
                <li key={note.id} className="rounded-md border border-border px-3 py-2 text-sm">
                  {note.body}
                  <span className="ml-2 text-xs text-muted-foreground">
                    {new Date(note.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
