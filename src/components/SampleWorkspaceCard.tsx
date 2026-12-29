import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { openFileInEditor } from '@/lib/layout';
import {
  buildSampleFiles,
  parseSampleMarker,
  SAMPLE_CHAT_MESSAGES,
  SAMPLE_CHAT_TITLE,
  SAMPLE_TABLE,
  SAMPLE_TABLE_ROWS,
  SAMPLE_TABLE_SCHEMA,
  SAMPLE_WORKSPACE_DIR,
  type SampleMarker,
  serializeSampleMarker,
} from '@/lib/sample-workspace/build-sample-files';
import { useTRPCClient } from '@/lib/trpc';

const MARKER_KEY = 'dockflow-sample-workspace-v1';

/**
 * UX §1 sample workspace: one click creates clearly labelled demo
 * content for every panel — document, diagram and sheet files under
 * one folder, a seeded Agent chat, and a real `sample_tasks` database
 * table with rows. One click deletes all of it again. The marker
 * remembers the chat/table ids so delete survives reloads.
 */
export function SampleWorkspaceCard() {
  const { t } = useTranslation();
  const client = useTRPCClient();
  const [marker, setMarker] = useState<SampleMarker | null>(() => {
    try {
      return parseSampleMarker(localStorage.getItem(MARKER_KEY));
    } catch {
      return null;
    }
  });
  const [busy, setBusy] = useState(false);

  const persist = (next: SampleMarker | null) => {
    setMarker(next);
    try {
      if (next) localStorage.setItem(MARKER_KEY, serializeSampleMarker(next));
      else localStorage.removeItem(MARKER_KEY);
    } catch {
      // Marker is a convenience; the content exists either way.
    }
  };

  const create = async () => {
    setBusy(true);
    const created: SampleMarker = { dir: SAMPLE_WORKSPACE_DIR, conversationId: null, table: null };
    try {
      const files = buildSampleFiles();
      for (const file of files) {
        await client.files.write.mutate({ path: file.path, content: file.content });
      }
      const conversation = await client.agent.conversations.create.mutate({
        title: SAMPLE_CHAT_TITLE,
      });
      created.conversationId = conversation.id;
      for (const message of SAMPLE_CHAT_MESSAGES) {
        await client.agent.messages.append.mutate({
          conversationId: conversation.id,
          role: message.role,
          parts: [{ type: 'text', text: message.text }],
        });
      }
      await client.db.createTable.mutate({
        schema: SAMPLE_TABLE_SCHEMA,
        name: SAMPLE_TABLE,
        columns: [
          { name: 'task', type: 'text', nullable: false, primaryKey: false },
          { name: 'owner', type: 'text', nullable: true, primaryKey: false },
          { name: 'status', type: 'text', nullable: true, primaryKey: false },
        ],
      });
      created.table = SAMPLE_TABLE;
      for (const row of SAMPLE_TABLE_ROWS) {
        await client.db.insertRow.mutate({
          schema: SAMPLE_TABLE_SCHEMA,
          table: SAMPLE_TABLE,
          values: row,
        });
      }
      persist(created);
      toast.add({
        title: t('launchpad.sampleCreated'),
        description: t('launchpad.sampleCreatedHint'),
      });
      const firstFile = files[0];
      if (firstFile) openFileInEditor(firstFile.path, { permanent: true });
    } catch (error) {
      // Roll back whatever landed so a half sample never strands.
      await deleteSampleContent(created).catch(() => undefined);
      toast.add({
        title: t('launchpad.sampleFailed'),
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setBusy(false);
    }
  };

  const deleteSampleContent = async (target: SampleMarker) => {
    const failures: string[] = [];
    if (target.table) {
      await client.db.dropTable
        .mutate({ schema: SAMPLE_TABLE_SCHEMA, table: target.table, cascade: false })
        .catch((error: unknown) =>
          failures.push(error instanceof Error ? error.message : String(error)),
        );
    }
    if (target.conversationId !== null) {
      await client.agent.conversations.delete
        .mutate({ id: target.conversationId })
        .catch((error: unknown) =>
          failures.push(error instanceof Error ? error.message : String(error)),
        );
    }
    await client.files.delete
      .mutate({ path: target.dir })
      .catch((error: unknown) =>
        failures.push(error instanceof Error ? error.message : String(error)),
      );
    if (failures.length) throw new Error(failures.join('; '));
  };

  const deleteSample = async () => {
    if (!marker) return;
    setBusy(true);
    try {
      await deleteSampleContent(marker);
      persist(null);
      toast.add({ title: t('launchpad.sampleDeleted') });
    } catch (error) {
      toast.add({
        title: t('launchpad.sampleFailed'),
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setBusy(false);
    }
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
