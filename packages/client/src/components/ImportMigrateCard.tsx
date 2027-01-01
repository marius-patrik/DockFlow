import { fetchAllBrowserBookmarks } from '@dockflow/plugin-browser/functions/browser-bookmarks/fetch-all-browser-bookmarks';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { getSettingsValues } from '@/lib/get-settings-values';
import {
  type ImportedBookmark,
  parseBrowserBookmarks,
} from '@/lib/import-migrate/parse-browser-bookmarks';
import {
  parseVscodeSettings,
  type VscodeSettingsImport,
} from '@/lib/import-migrate/parse-vscode-settings';
import { planBookmarkImport } from '@/lib/import-migrate/plan-bookmark-import';
import { serializeVscodeSettings } from '@/lib/import-migrate/serialize-vscode-settings';
import {
  type ProfileFolder,
  parseProfileFolder,
  parseProfileState,
  profileFromFiles,
} from '@/lib/theme-stack';
import { useTRPCClient } from '@/lib/trpc';
import { updateSettingsValues } from '@/lib/update-settings-values';

/**
 * UX §1 import/migrate (contract .agents/requirements/import-migrate.md):
 * VS Code settings/theme and browser bookmarks, always preview first,
 * apply explicitly, undo exactly what the import changed.
 */

type Preview =
  | { kind: 'settings'; result: VscodeSettingsImport }
  | { kind: 'theme'; profile: ProfileFolder }
  | { kind: 'bookmarks'; fresh: ImportedBookmark[]; duplicates: number };

function formatValue(value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return (text ?? '—').slice(0, 48);
}

export function ImportMigrateCard() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const client = useTRPCClient();
  const vscodeInput = useRef<HTMLInputElement>(null);
  const bookmarksInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const undoRef = useRef<(() => Promise<void>) | null>(null);

  const fail = (error: unknown) =>
    toast.add({
      title: t('launchpad.importFailed'),
      description: error instanceof Error ? error.message : String(error),
    });

  const pickVscode = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const settings = parseVscodeSettings(text, getSettingsValues());
      if (settings && (settings.mapped.length > 0 || settings.skipped.length > 0)) {
        setPreview({ kind: 'settings', result: settings });
        return;
      }
      const profile = profileFromFiles({ [file.name]: text });
      const parsed = profile ? parseProfileFolder(profile) : null;
      if (parsed) {
        setPreview({ kind: 'theme', profile: parsed });
        return;
      }
      toast.add({ title: t('launchpad.importNone') });
    } catch (error) {
      fail(error);
    }
  };

  const pickBookmarks = async (file: File | undefined) => {
    if (!file) return;
    try {
      const entries = parseBrowserBookmarks(await file.text());
      if (entries.length === 0) {
        toast.add({ title: t('launchpad.importNone') });
        return;
      }
      let existingUrls = new Set<string>();
      if (session) {
        const existing = await fetchAllBrowserBookmarks((cursor) =>
          client.browser.bookmarks.list.query({ cursor, limit: 500 }),
        );
        existingUrls = new Set(existing.map((entry) => entry.url));
      }
      const plan = planBookmarkImport(entries, existingUrls);
      setPreview({ kind: 'bookmarks', fresh: plan.fresh, duplicates: plan.duplicates.length });
    } catch (error) {
      fail(error);
    }
  };

  const apply = async () => {
    if (!preview || busy) return;
    setBusy(true);
    try {
      if (preview.kind === 'settings') {
        const prior: Record<string, unknown> = {};
        const current = getSettingsValues();
        for (const key of Object.keys(preview.result.patch)) prior[key] = current[key];
        prior['general.vscodeSettingsPreserved'] = current['general.vscodeSettingsPreserved'];
        updateSettingsValues({
          ...preview.result.patch,
          // Unknown/extension/language keys ride along verbatim so
          // Export re-emits the imported document losslessly.
          'general.vscodeSettingsPreserved': preview.result.preserved,
        });
        undoRef.current = async () => {
          updateSettingsValues(prior);
        };
      } else if (preview.kind === 'theme') {
        const priorRaw = getSettingsValues()['appearance.profileState'];
        const state = parseProfileState(priorRaw);
        updateSettingsValues({
          'appearance.profileState': {
            ...state,
            userProfiles: [
              ...state.userProfiles.filter((p) => p.manifest.id !== preview.profile.manifest.id),
              preview.profile,
            ],
          },
        });
        undoRef.current = async () => {
          updateSettingsValues({ 'appearance.profileState': priorRaw });
        };
      } else {
        if (!session) return;
        const existing = await fetchAllBrowserBookmarks((cursor) =>
          client.browser.bookmarks.list.query({ cursor, limit: 500 }),
        );
        const existingIds = new Set(existing.map((entry) => entry.id));
        const createdIds: number[] = [];
        for (let i = 0; i < preview.fresh.length; i += 10) {
          const chunk = preview.fresh.slice(i, i + 10);
          const rows = await Promise.all(
            chunk.map((entry) =>
              client.browser.bookmarks.add.mutate({
                url: entry.url,
                title: entry.title,
                folder: entry.folder,
              }),
            ),
          );
          for (const row of rows) if (!existingIds.has(row.id)) createdIds.push(row.id);
        }
        undoRef.current = async () => {
          for (let i = 0; i < createdIds.length; i += 10) {
            await Promise.all(
              createdIds
                .slice(i, i + 10)
                .map((id) => client.browser.bookmarks.remove.mutate({ id })),
            );
          }
        };
      }
      setPreview(null);
      setCanUndo(true);
      toast.add({ title: t('launchpad.importApplied') });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    if (!undoRef.current || busy) return;
    setBusy(true);
    try {
      await undoRef.current();
      undoRef.current = null;
      setCanUndo(false);
      toast.add({ title: t('launchpad.importUndone') });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const exportVscode = () => {
    const values = getSettingsValues();
    const preservedRaw = values['general.vscodeSettingsPreserved'];
    const result = serializeVscodeSettings(values, {
      preserved:
        preservedRaw && typeof preservedRaw === 'object' && !Array.isArray(preservedRaw)
          ? (preservedRaw as Record<string, unknown>)
          : undefined,
    });
    const url = URL.createObjectURL(new Blob([result.text], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'settings.json';
    anchor.click();
    URL.revokeObjectURL(url);
    toast.add({
      title: t('launchpad.exportVscodeDone', {
        count: result.exported.length + result.dockflowNamespaced.length + result.preserved.length,
      }),
    });
  };

  const current = getSettingsValues();
  const applyDisabled =
    busy || (preview?.kind === 'bookmarks' && (!session || preview.fresh.length === 0));

  return (
    <div className="pointer-events-auto flex max-w-md flex-col items-center gap-1.5 rounded-lg border border-dashed border-border bg-card px-4 py-3">
      <p className="text-sm font-medium">{t('launchpad.importTitle')}</p>
      <p className="text-xs leading-ui text-muted-foreground">{t('launchpad.importHint')}</p>
      <input
        ref={vscodeInput}
        type="file"
        accept=".json,.jsonc"
        className="hidden"
        aria-label={t('launchpad.importVscode')}
        onChange={(event) => {
          fireAndForget('import vscode settings file', pickVscode(event.target.files?.[0]));
          event.target.value = '';
        }}
      />
      <input
        ref={bookmarksInput}
        type="file"
        accept=".html,.htm,.json"
        className="hidden"
        aria-label={t('launchpad.importBookmarks')}
        onChange={(event) => {
          fireAndForget('import bookmarks file', pickBookmarks(event.target.files?.[0]));
          event.target.value = '';
        }}
      />
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => vscodeInput.current?.click()}
        >
          {t('launchpad.importVscode')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => bookmarksInput.current?.click()}
        >
          {t('launchpad.importBookmarks')}
        </Button>
        <Button variant="outline" size="sm" disabled={busy} onClick={exportVscode}>
          {t('launchpad.exportVscode')}
        </Button>
        {canUndo ? (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void undo()}>
            {t('launchpad.importUndo')}
          </Button>
        ) : null}
      </div>
      {preview ? (
        <div className="flex w-full flex-col gap-1.5 text-start" data-import-preview="">
          {preview.kind === 'settings' ? (
            <>
              <p className="text-xs font-medium">
                {t('launchpad.importPreviewSettings', { count: preview.result.mapped.length })}
              </p>
              <ul className="max-h-40 overflow-auto text-xs text-muted-foreground">
                {preview.result.mapped.map((entry) => (
                  <li key={entry.to} className="truncate">
                    {entry.to}: {formatValue(current[entry.to])} → {formatValue(entry.value)}
                  </li>
                ))}
                {preview.result.skipped.map((entry) => (
                  <li key={entry.key} className="truncate">
                    {t('launchpad.importSkipped', { key: entry.key, reason: entry.reason })}
                  </li>
                ))}
              </ul>
            </>
          ) : preview.kind === 'theme' ? (
            <p className="text-xs font-medium">
              {t('launchpad.importPreviewTheme', { name: preview.profile.manifest.label })}
            </p>
          ) : (
            <>
              <p className="text-xs font-medium">
                {t('launchpad.importPreviewBookmarks', {
                  count: preview.fresh.length,
                  duplicates: preview.duplicates,
                })}
              </p>
              <ul className="max-h-40 overflow-auto text-xs text-muted-foreground">
                {preview.fresh.slice(0, 8).map((entry) => (
                  <li key={entry.url} className="truncate">
                    {entry.folder ? `${entry.folder} / ` : ''}
                    {entry.title} — {entry.url}
                  </li>
                ))}
              </ul>
              {!session ? (
                <p className="text-xs text-muted-foreground">
                  {t('launchpad.importSignInBookmarks')}
                </p>
              ) : null}
            </>
          )}
          <div className="flex gap-2">
            <Button size="sm" disabled={applyDisabled} onClick={() => void apply()}>
              {t('launchpad.importApply')}
            </Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => setPreview(null)}>
              {t('launchpad.importCancel')}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
