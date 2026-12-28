import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { openFileInEditor } from '@/lib/layout';
import { buildSampleFiles, SAMPLE_WORKSPACE_DIR } from '@/lib/sample-workspace/build-sample-files';
import { useTRPC } from '@/lib/trpc';

const MARKER_KEY = 'dockflow-sample-workspace-v1';

/**
 * UX §1 sample workspace: one click creates clearly labelled demo
 * files (document, diagram, table) under a single folder; one click
 * deletes that folder again. The marker only remembers that we
 * created it, so the delete offer survives reloads.
 */
export function SampleWorkspaceCard() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [created, setCreated] = useState(() => {
    try {
      return localStorage.getItem(MARKER_KEY) === SAMPLE_WORKSPACE_DIR;
    } catch {
      return false;
    }
  });
  const write = useMutation(trpc.files.write.mutationOptions());
  const remove = useMutation(trpc.files.delete.mutationOptions());
  const busy = write.isPending || remove.isPending;

  const create = async () => {
    try {
      const files = buildSampleFiles();
      for (const file of files) {
        await write.mutateAsync({ path: file.path, content: file.content });
      }
      try {
        localStorage.setItem(MARKER_KEY, SAMPLE_WORKSPACE_DIR);
      } catch {
        // Marker is a convenience; the files exist either way.
      }
      setCreated(true);
      toast.add({
        title: t('launchpad.sampleCreated'),
        description: t('launchpad.sampleCreatedHint'),
      });
      const firstFile = files[0];
      if (firstFile) openFileInEditor(firstFile.path, { permanent: true });
    } catch (error) {
      toast.add({
        title: t('launchpad.sampleFailed'),
        description: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const deleteSample = async () => {
    try {
      await remove.mutateAsync({ path: SAMPLE_WORKSPACE_DIR });
      try {
        localStorage.removeItem(MARKER_KEY);
      } catch {
        // See create().
      }
      setCreated(false);
      toast.add({ title: t('launchpad.sampleDeleted') });
    } catch (error) {
      toast.add({
        title: t('launchpad.sampleFailed'),
        description: error instanceof Error ? error.message : String(error),
      });
    }
  };

  return (
    <div className="pointer-events-auto flex max-w-md flex-col items-center gap-1.5 rounded-lg border border-dashed border-border bg-card px-4 py-3">
      <p className="text-sm font-medium">{t('launchpad.sampleTitle')}</p>
      <p className="text-xs leading-ui text-muted-foreground">{t('launchpad.sampleHint')}</p>
      {created ? (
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
