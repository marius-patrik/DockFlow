import { ArrowDown, ArrowUp, Eye, EyeOff, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { OFFLINE_QUALITIES } from '@/lib/music-offline';
import {
  activeScrobbleServices,
  deleteCustomEqPreset,
  moveSection,
  parseCustomEqPresets,
  parseScrobbleServices,
  resolveMusicSettings,
  saveCustomEqPreset,
  toggleSection,
} from '@/lib/music-settings';
import { getSettingsValues, updateSettingsValues } from '@/lib/settings';

/**
 * Music slice 20: Settings & customisation view. Every control writes
 * the canonical `music.*` shell settings (Settings → Music shows the
 * same fields; values sync per account). List-shaped options —
 * sidebar/home section order, custom EQ presets, scrobble services,
 * source priorities — live in JSON-string settings validated by
 * `src/lib/music-settings.ts`.
 */
export function MusicSettingsView({
  eqGains,
  onApplyEqPreset,
}: {
  eqGains: number[];
  onApplyEqPreset: (gains: number[]) => void;
}) {
  const { t } = useTranslation();
  const [, setRevision] = useState(0);
  const [presetName, setPresetName] = useState('');
  const values = getSettingsValues();
  const settings = resolveMusicSettings(values);
  const presets = parseCustomEqPresets(values['music.customEqPresets']);
  const scrobble = parseScrobbleServices(values['music.scrobbleServices']);

  const patch = (next: Record<string, unknown>) => {
    updateSettingsValues(next);
    setRevision((r) => r + 1);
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
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => patch({ [key]: Number(e.target.value) })}
        className="w-24 rounded-md border bg-background px-2 py-1.5"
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
          <button
            type="button"
            aria-label={t('music.settingsMoveUp')}
            onClick={() => patch({ [key]: JSON.stringify(moveSection(sections, section.id, -1)) })}
            className="rounded border px-1.5 py-1"
          >
            <ArrowUp className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={t('music.settingsMoveDown')}
            onClick={() => patch({ [key]: JSON.stringify(moveSection(sections, section.id, 1)) })}
            className="rounded border px-1.5 py-1"
          >
            <ArrowDown className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={t('music.settingsToggleSection')}
            disabled={section.id === 'settings'}
            onClick={() => patch({ [key]: JSON.stringify(toggleSection(sections, section.id)) })}
            className="rounded border px-1.5 py-1 disabled:opacity-40"
          >
            {section.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
          </button>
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
          <button
            type="button"
            aria-label={t('music.settingsMoveUp')}
            disabled={index === 0}
            onClick={() => {
              const next = [...sources];
              [next[index - 1], next[index]] = [next[index], next[index - 1]];
              patch({ [key]: next.join(', ') });
            }}
            className="rounded border px-1.5 py-1 disabled:opacity-40"
          >
            <ArrowUp className="size-3.5" />
          </button>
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
        <p className="text-sm font-medium">{t('music.settingsEqPresets')}</p>
        {presets.map((preset) => (
          <div key={preset.name} className="flex items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => onApplyEqPreset(preset.gains)}
              className="min-w-0 flex-1 truncate rounded-md border px-2 py-1.5 text-left hover:bg-muted"
            >
              {preset.name}
            </button>
            <button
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
            </button>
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
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <button type="submit" className="rounded-md border px-3 py-1.5 text-sm">
            {t('music.settingsSavePreset')}
          </button>
        </form>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t('music.settingsScrobble')}</p>
        <p className="text-sm text-muted-foreground">{t('music.settingsScrobbleHint')}</p>
        {scrobble.map((service) => (
          <div key={service.id} className="flex items-center gap-2 text-sm">
            <span className="w-28 shrink-0 capitalize">{service.id}</span>
            <input
              value={service.username}
              placeholder={t('music.settingsUsername')}
              onChange={(e) =>
                patch({
                  'music.scrobbleServices': JSON.stringify(
                    scrobble.map((s) =>
                      s.id === service.id ? { ...s, username: e.target.value } : s,
                    ),
                  ),
                })
              }
              className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5"
            />
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={service.enabled}
                onChange={(e) =>
                  patch({
                    'music.scrobbleServices': JSON.stringify(
                      scrobble.map((s) =>
                        s.id === service.id ? { ...s, enabled: e.target.checked } : s,
                      ),
                    ),
                  })
                }
              />
              {t('music.settingsEnabled')}
            </label>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">
          {t('music.settingsScrobbleActive', { count: activeScrobbleServices(scrobble).length })}
        </p>
      </div>
    </div>
  );
}
