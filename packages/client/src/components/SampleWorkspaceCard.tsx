import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { removeScopedMirror } from '@/lib/account-mirror/remove-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { openFileInEditor } from '@/lib/layout';
import {
  buildSampleFiles,
  SAMPLE_CHAT_TITLE,
  SAMPLE_TABLE,
  SAMPLE_TABLE_ROWS,
  SAMPLE_WORKSPACE_DIR,
} from '@/lib/sample-workspace/build-sample-files';
import { parseSampleMarker } from '@/lib/sample-workspace/parse-sample-marker';
import type { SampleMarker } from '@/lib/sample-workspace/sample-marker';
import { serializeSampleMarker } from '@/lib/sample-workspace/serialize-sample-marker';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

const MARKER_KEY = 'dockflow-sample-workspace-v1';

function readMarker(): SampleMarker | null {
  try {
    return parseSampleMarker(readScopedMirror(MARKER_KEY));
  } catch (error) {
    ignoreCaughtError(
      'read sample workspace marker',
      error,
      'an unreadable sample marker reads as none',
    );
    return null;
  }
}

/**
 * UX §1 sample workspace: one click creates clearly labelled demo
 * content — files (document, diagram, table) under one folder, a
 * seeded sample chat, and a real `sample_tasks` database table with
 * rows — so every panel can be tried without setup. One click
 * deletes exactly what was created; a pre-existing table of the
 * same name is left alone. The marker records what this device
 * created, so the delete offer survives reloads.
 */
export function SampleWorkspaceCard() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const [marker, setMarker] = useState<SampleMarker | null>(readMarker);
  const [busy, setBusy] = useState(false);
  const write = useMutation(trpc.files.write.mutationOptions());
  const remove = useMutation(trpc.files.delete.mutationOptions());

  const persist = (next: SampleMarker | null) => {
    try {
      if (next) writeScopedMirror(MARKER_KEY, serializeSampleMarker(next));
      else removeScopedMirror(MARKER_KEY);
    } catch {
      // Marker is a convenience; the content exists either way.
    }
    setMarker(next);
  };

  const create = async () => {
    setBusy(true);
    const failures: string[] = [];
    try {
      const files = buildSampleFiles();
      for (const file of files) {
        await write.mutateAsync({ path: file.path, content: file.content });
      }
      let conversationId: number | null = null;
      try {
        const chat = await client.agent.conversations.create.mutate({
          kind: 'agent',
          title: SAMPLE_CHAT_TITLE,
        });
        conversationId = chat.id;
      } catch (error) {
        failures.push(error instanceof Error ? error.message : String(error));
      }
      let tableCreated = false;
      try {
        await client.db.createTable.mutate({
          connectionId: null,
          schema: SAMPLE_TABLE.schema,
          name: SAMPLE_TABLE.name,
          columns: [
            { name: 'task', type: 'text', nullable: false, primaryKey: false },
            { name: 'owner', type: 'text', nullable: true, primaryKey: false },
            { name: 'status', type: 'text', nullable: true, primaryKey: false },
          ],
        });
        tableCreated = true;
        for (const row of SAMPLE_TABLE_ROWS) {
          await client.db.insertRow.mutate({
            connectionId: null,
            schema: SAMPLE_TABLE.schema,
            table: SAMPLE_TABLE.name,
            values: row,
          });
        }
      } catch (error) {
        // Table already there (or no database): keep the sample
        // files/chat and never claim the table as ours to delete.
        failures.push(error instanceof Error ? error.message : String(error));
      }
      persist({ dir: SAMPLE_WORKSPACE_DIR, conversationId, tableCreated });
      toast.add({
        title: t('launchpad.sampleCreated'),
        description: failures.length > 0 ? failures.join(' ') : t('launchpad.sampleCreatedHint'),
      });
      const firstFile = files[0];
      if (firstFile) openFileInEditor(firstFile.path, { permanent: true });
    } catch (error) {
      toast.add({
        title: t('launchpad.sampleFailed'),
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setBusy(false);
    }
  };

  const deleteSample = async () => {
    if (!marker) return;
    setBusy(true);
    const failures: string[] = [];
    try {
      await remove.mutateAsync({ path: SAMPLE_WORKSPACE_DIR });
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
    if (marker.conversationId !== null) {
      try {
        await client.agent.conversations.delete.mutate({ id: marker.conversationId });
      } catch (error) {
        failures.push(error instanceof Error ? error.message : String(error));
      }
    }
    if (marker.tableCreated) {
      try {
        await client.db.dropTable.mutate({
          connectionId: null,
          schema: SAMPLE_TABLE.schema,
          table: SAMPLE_TABLE.name,
          cascade: false,
        });
      } catch (error) {
        failures.push(error instanceof Error ? error.message : String(error));
      }
    }
    setBusy(false);
    if (failures.length > 0) {
      toast.add({ title: t('launchpad.sampleFailed'), description: failures.join(' ') });
      return;
    }
    persist(null);
    toast.add({ title: t('launchpad.sampleDeleted') });
  };

  return (
    <div className="pointer-events-auto flex max-w-md flex-col items-center gap-1.5 rounded-lg border border-dashed border-border bg-card px-4 py-3">
      <p className="text-sm font-medium">{t('launchpad.sampleTitle')}</p>
      <p className="text-xs leading-ui text-muted-foreground">{t('launchpad.sampleHint')}</p>
      {marker ? (
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void deleteSample()}>
          {t('launchpad.sampleDelete')}
        </Button>
      ) : (
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void create()}>
          {t('launchpad.sampleCreate')}
        </Button>
      )}
    </div>
  );
}
