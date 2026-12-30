import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { getSettingsValues, updateSettingsValues } from '@dockflow/lib/settings';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Eye, EyeOff, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { addLibraryRoot } from '@/lib/add-library-root';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { deleteCustomEqPreset } from '@/lib/delete-custom-eq-preset';
import { getSettingsValues } from '@/lib/get-settings-values';
import { moveTrackColumn } from '@/lib/move-track-column';
import { OFFLINE_QUALITIES } from '@/lib/music-offline';
import { moveSection } from '@/lib/music-settings-move-section';
import { parseCustomEqPresets } from '@/lib/parse-custom-eq-presets';
import { parseLibraryRoots } from '@/lib/parse-library-roots';
import { parseTrackColumns } from '@/lib/parse-track-columns';
import { removeLibraryRoot } from '@/lib/remove-library-root';
import { resolveMusicSettings } from '@/lib/resolve-music-settings';
import { saveCustomEqPreset } from '@/lib/save-custom-eq-preset';
import { toggleLibraryRoot } from '@/lib/toggle-library-root';
import { toggleSection } from '@/lib/toggle-section';
import { toggleTrackColumn } from '@/lib/toggle-track-column';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { updateSettingsValues } from '@/lib/update-settings-values';

/**
 * Music slice 20: Settings & customisation view. Every control writes
 * the canonical `music.*` shell settings (Settings → Music shows the
 * same fields; values sync per account). List-shaped options —
 * sidebar/home section order, custom EQ presets,
 * source priorities — live in JSON-string settings validated by
 * `packages/client/src/lib/music-settings.ts`.
 */
export function MusicSettingsView({
  eqGains,
  onApplyEqPreset,
}: {
  eqGains: number[];
  onApplyEqPreset: (gains: number[]) => void;
}) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const queryClient = useQueryClient();
  const trpcClient = { music: getMusicHost().useMusicClient() };
  const scanChunk = useMutation(trpc.music.scanHostFolder.mutationOptions());
  const [, setRevision] = useState(0);
  const [presetName, setPresetName] = useState('');
  const [rootPath, setRootPath] = useState('');
  const [rootInfo, setRootInfo] = useState<Record<string, string>>({});
  const [scanning, setScanning] = useState<string | null>(null);
  const values = getSettingsValues();
  const settings = resolveMusicSettings(values);
  const presets = parseCustomEqPresets(values['music.customEqPresets']);
  const roots = parseLibraryRoots(values['music.libraryRoots']);
  const columns = parseTrackColumns(values['music.trackColumns']);

  const patch = (next: Record<string, unknown>) => {
    updateSettingsValues(next);
    setRevision((r) => r + 1);
  };

  const checkRoot = async (path: string) => {
    try {
      const status = await trpcClient.music.libraryRootStatus.query({ path });
      setRootInfo((current) => ({
        ...current,
        [path]: !status.exists
          ? t('music.settingsRootMissing')
          : !status.isDirectory
            ? t('music.settingsRootNotDirectory')
            : t('music.settingsRootFiles', { count: status.audioFiles }),
      }));
      return status;
    } catch (error) {
      toast.add({ type: 'error', title: error instanceof Error ? error.message : String(error) });
      return null;
    }
  };

  const scanRoot = async (path: string) => {
    setScanning(path);
    let offset = 0;
    let imported = 0;
    try {
      for (;;) {
        const result = await scanChunk.mutateAsync({ path, offset, limit: 100 });
        imported += result.imported;
        setRootInfo((current) => ({
          ...current,
          [path]: t('music.settingsScanning', { path, percent: result.percent }),
        }));
        if (result.done || result.nextOffset === null) break;
        offset = result.nextOffset;
      }
      writeScopedMirror('dockflow.music.lastRootScanMs', String(Date.now()));
      toast.add({ type: 'success', title: t('music.settingsScanDone', { count: imported }) });
      fireAndForget(
        'invalidate music library queries',
        queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
      );
    } catch (error) {
      toast.add({ type: 'error', title: error instanceof Error ? error.message : String(error) });
    } finally {
      setScanning(null);
      fireAndForget('check music library root', checkRoot(path));
    }
  };

  const qualitySelect = (label: string, key: string, value: string) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <select
        value={value}
        onChange={(e) => patch({ [key]: e.target.value })}
        className="rounded-md border bg-background px-2 py-1.5"
      >
        {OFFLINE_QUALITIES.map((q) => (
          <option key={q} value={q}>
            {t(`music.quality_${q}`)}
          </option>
        ))}
      </select>
    </label>
  );

  const toggle = (label: string, key: string, value: boolean) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => patch({ [key]: e.target.checked })} />
    </label>
  );

  const number = (
    label: string,
    key: string,
    value: number,
    min: number,
    max: number,
    step: number,
  ) => (
    <label
      className="flex items-center justify-between gap-3 text-sm"
      htmlFor={`music-setting-${key}`}
    >
      <span>{label}</span>
      <NumericInput
        id={`music-setting-${key}`}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(next) => patch({ [key]: next })}
        className="w-24"
      />
    </label>
  );

  const sectionList = (
    title: string,
    key: string,
    sections: typeof settings.sidebarSections,
    labelFor: (id: string) => string,
  ) => (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-medium">{title}</p>
      {sections.map((section) => (
        <div key={section.id} className="flex items-center gap-2 text-sm">
          <span className={`min-w-0 flex-1 truncate ${section.visible ? '' : 'opacity-50'}`}>
            {labelFor(section.id)}
          </span>
          <Button
            variant="plain"
            size="none"
            type="button"
            aria-label={t('music.settingsMoveUp')}
            onClick={() => patch({ [key]: JSON.stringify(moveSection(sections, section.id, -1)) })}
            className="rounded border px-1.5 py-1"
          >
            <ArrowUp className="size-3.5" />
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            aria-label={t('music.settingsMoveDown')}
            onClick={() => patch({ [key]: JSON.stringify(moveSection(sections, section.id, 1)) })}
            className="rounded border px-1.5 py-1"
          >
            <ArrowDown className="size-3.5" />
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            aria-label={t('music.settingsToggleSection')}
            disabled={section.id === 'settings'}
            onClick={() => patch({ [key]: JSON.stringify(toggleSection(sections, section.id)) })}
            className="rounded border px-1.5 py-1 disabled:opacity-40"
          >
            {section.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
          </Button>
        </div>
      ))}
    </div>
  );

  const sourceList = (title: string, key: string, sources: string[]) => (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-medium">{title}</p>
      {sources.map((source, index) => (
        <div key={source} className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate">
            {index + 1}. {source}
          </span>
          <Button
            variant="plain"
            size="none"
            type="button"
            aria-label={t('music.settingsMoveUp')}
            disabled={index === 0}
            onClick={() => {
              const next = [...sources];
              const currentItem = next[index];
              const previousItem = next[index - 1];
              if (currentItem === undefined || previousItem === undefined) return;
              next[index - 1] = currentItem;
              next[index] = previousItem;
              patch({ [key]: next.join(', ') });
            }}
            className="rounded border px-1.5 py-1 disabled:opacity-40"
          >
            <ArrowUp className="size-3.5" />
          </Button>
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold">{t('music.settings')}</h2>
        <p className="text-sm text-muted-foreground">{t('music.settingsHint')}</p>
      </div>

      <div className="flex flex-col gap-2">
        {qualitySelect(
          t('music.settingsStreamQuality'),
          'music.streamQuality',
          settings.streamQuality,
        )}
        {qualitySelect(
          t('music.settingsMeteredQuality'),
          'music.meteredStreamQuality',
          settings.meteredStreamQuality,
        )}
        {qualitySelect(
          t('music.settingsDownloadQuality'),
          'music.downloadQuality',
          settings.downloadQuality,
        )}
        {toggle(t('music.settingsNormalise'), 'music.normalise', settings.normalise)}
        {number(
          t('music.settingsCrossfade'),
          'music.crossfadeSec',
          settings.crossfadeSec,
          0,
          12,
          0.5,
        )}
        {toggle(t('music.settingsGapless'), 'music.gapless', settings.gapless)}
        {toggle(t('music.settingsAutomix'), 'music.automix', settings.automix)}
        {toggle(
          t('music.settingsAutoplaySimilar'),
          'music.autoplaySimilar',
          settings.autoplaySimilar,
        )}
        {toggle(t('music.settingsExplicitFilter'), 'music.explicitFilter', settings.explicitFilter)}
        {toggle(t('music.settingsNotifications'), 'music.notifications', settings.notifications)}
        {toggle(t('music.settingsArtworkAccent'), 'music.artworkAccent', settings.artworkAccent)}
        {toggle(t('music.settingsAutoTag'), 'music.autoTag', settings.autoTag)}
        {number(
          t('music.settingsStorageLimit'),
          'music.storageLimitMb',
          settings.storageLimitMb,
          0,
          100000,
          100,
        )}
        {number(
          t('music.settingsScanInterval'),
          'music.scanIntervalHours',
          settings.scanIntervalHours,
          0,
          168,
          1,
        )}
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>{t('music.settingsDensity')}</span>
          <select
            value={settings.density}
            onChange={(e) => patch({ 'music.density': e.target.value })}
            className="rounded-md border bg-background px-2 py-1.5"
          >
            <option value="comfortable">{t('music.settingsComfortable')}</option>
            <option value="compact">{t('music.settingsCompact')}</option>
          </select>
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>{t('music.settingsArtworkSize')}</span>
          <select
            value={settings.artworkSize}
            onChange={(e) => patch({ 'music.artworkSize': e.target.value })}
            className="rounded-md border bg-background px-2 py-1.5"
          >
            <option value="small">{t('music.settingsSmall')}</option>
            <option value="medium">{t('music.settingsMedium')}</option>
            <option value="large">{t('music.settingsLarge')}</option>
          </select>
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>{t('music.settingsVisualizer')}</span>
          <select
            value={settings.visualizerDefault}
            onChange={(e) => patch({ 'music.visualizerDefault': e.target.value })}
            className="rounded-md border bg-background px-2 py-1.5"
          >
            <option value="off">{t('music.settingsOff')}</option>
            <option value="bars">Bars</option>
            <option value="wave">Wave</option>
            <option value="circles">Circles</option>
          </select>
        </label>
      </div>

      {sectionList(
        t('music.settingsSidebarSections'),
        'music.sidebarSections',
        settings.sidebarSections,
        (id) => (id === 'browse' ? t('music.browse') : t(`music.${id}`)),
      )}
      {sectionList(
        t('music.settingsHomeSections'),
        'music.homeSections',
        settings.homeSections,
        (id) => t(`music.home_${id}`),
      )}
      {sourceList(t('music.settingsLyricsSources'), 'music.lyricsSources', settings.lyricsSources)}
      {sourceList(
        t('music.settingsMetadataSources'),
        'music.metadataSources',
        settings.metadataSources,
      )}

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t('music.settingsLibraryRoots')}</p>
        <p className="text-sm text-muted-foreground">{t('music.settingsLibraryRootsHint')}</p>
        {roots.map((root) => (
          <div key={root.path} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              aria-label={t('music.settingsEnabled')}
              checked={root.enabled}
              onChange={() =>
                patch({ 'music.libraryRoots': JSON.stringify(toggleLibraryRoot(roots, root.path)) })
              }
            />
            <span className={`min-w-0 flex-1 truncate ${root.enabled ? '' : 'opacity-50'}`}>
              {root.path}
              {rootInfo[root.path] ? (
                <span className="text-muted-foreground"> · {rootInfo[root.path]}</span>
              ) : null}
            </span>
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={t('music.settingsScanRoot')}
              disabled={scanning !== null}
              onClick={() => void scanRoot(root.path)}
              className="rounded border px-1.5 py-1 disabled:opacity-40"
            >
              <RefreshCw className="size-3.5" />
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={t('music.removeLibraryFolder')}
              onClick={() =>
                patch({ 'music.libraryRoots': JSON.stringify(removeLibraryRoot(roots, root.path)) })
              }
              className="rounded border px-1.5 py-1"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const result = addLibraryRoot(roots, rootPath);
            if (result.error) {
              toast.add({ type: 'error', title: result.error });
              return;
            }
            patch({ 'music.libraryRoots': JSON.stringify(result.roots) });
            const added = result.roots[result.roots.length - 1];
            setRootPath('');
            if (added) void checkRoot(added.path);
          }}
        >
          <input
            value={rootPath}
            onChange={(e) => setRootPath(e.target.value)}
            placeholder={t('music.settingsRootPath')}
            aria-label={t('music.settingsRootPath')}
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <Button
            variant="plain"
            size="none"
            type="submit"
            className="rounded-md border px-3 py-1.5 text-sm"
          >
            {t('music.settingsAddRoot')}
          </Button>
        </form>
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">{t('music.settingsTrackColumns')}</p>
        <p className="text-sm text-muted-foreground">{t('music.settingsTrackColumnsHint')}</p>
        {columns.map((column) => (
          <div key={column.id} className="flex items-center gap-2 text-sm">
            <span className={`min-w-0 flex-1 truncate ${column.visible ? '' : 'opacity-50'}`}>
              {t(`music.column_${column.id}`)}
            </span>
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={t('music.settingsMoveUp')}
              onClick={() =>
                patch({
                  'music.trackColumns': JSON.stringify(moveTrackColumn(columns, column.id, -1)),
                })
              }
              className="rounded border px-1.5 py-1"
            >
              <ArrowUp className="size-3.5" />
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={t('music.settingsMoveDown')}
              onClick={() =>
                patch({
                  'music.trackColumns': JSON.stringify(moveTrackColumn(columns, column.id, 1)),
                })
              }
              className="rounded border px-1.5 py-1"
            >
              <ArrowDown className="size-3.5" />
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={t('music.settingsToggleSection')}
              onClick={() =>
                patch({
                  'music.trackColumns': JSON.stringify(toggleTrackColumn(columns, column.id)),
                })
              }
              className="rounded border px-1.5 py-1"
            >
              {column.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            </Button>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t('music.settingsEqPresets')}</p>
        {presets.map((preset) => (
          <div key={preset.name} className="flex items-center gap-2 text-sm">
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => onApplyEqPreset(preset.gains)}
              className="min-w-0 flex-1 truncate inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-start hover:bg-muted"
            >
              {preset.name}
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={t('music.settingsDeletePreset')}
              onClick={() =>
                patch({
                  'music.customEqPresets': JSON.stringify(
                    deleteCustomEqPreset(presets, preset.name),
                  ),
                })
              }
              className="rounded border px-1.5 py-1"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!presetName.trim()) return;
            patch({
              'music.customEqPresets': JSON.stringify(
                saveCustomEqPreset(presets, presetName, eqGains),
              ),
            });
            setPresetName('');
          }}
        >
          <input
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder={t('music.settingsPresetName')}
            aria-label={t('music.settingsPresetName')}
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <Button
            variant="plain"
            size="none"
            type="submit"
            className="rounded-md border px-3 py-1.5 text-sm"
          >
            {t('music.settingsSavePreset')}
          </Button>
        </form>
      </div>
    </div>
  );
}
