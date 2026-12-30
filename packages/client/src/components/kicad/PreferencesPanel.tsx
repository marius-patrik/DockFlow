import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatBinding } from '@/lib/format-binding';
import { getBindingOverrides } from '@/lib/get-binding-overrides';
import {
  DEFAULT_PCB_PREFERENCES,
  findKeymapConflicts,
  formatMeasurement,
  PCB_COMMANDS,
  PCB_EDITORS,
  PCB_HELP_TOPICS,
  PCB_THEMES,
  type PcbPreferences,
  resolveKeymap,
  searchPcbHelp,
  themeById,
  themeContrastReport,
} from '@/lib/kicad/customisation';
import { gridSpacingInUnit } from '@/lib/kicad/grid-spacing-in-unit';
import { gridStepMm } from '@/lib/kicad/grid-step-mm';

/**
 * Preferences sub-editor (slice 19, §13): keymap preset (Dockflow /
 * KiCad-default), schematic + board colour themes with contrast
 * readout, grid/snap/cursor/selection/font preferences, mouse /
 * trackpad / touch gesture settings, reduced-motion and
 * screen-reader announcement toggles, locale units, and the
 * searchable command + hotkey reference with manual links.
 * Individual bindings rebind in Settings → Keybindings (the global
 * registry); conflicts in the resolved keymap surface here.
 */
export function PreferencesPanel({
  preferences,
  onChange,
}: {
  preferences: PcbPreferences;
  onChange: (next: PcbPreferences) => void;
}) {
  const { t, i18n } = useTranslation();
  const uid = useId();
  const [query, setQuery] = useState('');
  const patch = (partial: Partial<PcbPreferences>) => onChange({ ...preferences, ...partial });
  const resolved = useMemo(
    () => resolveKeymap(preferences.keymapPreset, getBindingOverrides()),
    [preferences.keymapPreset],
  );
  const conflicts = useMemo(() => findKeymapConflicts(resolved), [resolved]);
  const helpResults = useMemo(() => searchPcbHelp(query, 20), [query]);
  const bindingById = useMemo(
    () => new Map(resolved.map((entry) => [entry.commandId, entry])),
    [resolved],
  );
  const visibleCommands = query.trim()
    ? PCB_COMMANDS.filter((command) =>
        helpResults.some((result) => result.kind === 'command' && result.id === command.id),
      )
    : PCB_COMMANDS;

  const selectClass = 'h-8 rounded-md border bg-background px-2 text-sm';
  const labelClass = 'flex items-center justify-between gap-3 text-sm';
  const sectionClass = 'flex flex-col gap-2 rounded-md border p-3';

  const themeSelect = (
    label: string,
    value: string,
    apply: (themeId: string) => void,
    ariaLabel: string,
  ) => {
    const theme = themeById(value);
    const report = themeContrastReport(theme);
    const passing = report.filter((entry) => entry.passesAa).length;
    return (
      <div className="flex flex-col gap-1">
        <label className={labelClass}>
          <span>{label}</span>
          <select
            aria-label={ariaLabel}
            className={selectClass}
            value={value}
            onChange={(event) => apply(event.target.value)}
          >
            {PCB_THEMES.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-1" aria-hidden="true">
          {(
            [
              ['background', theme.schematic.background],
              ['wire', theme.schematic.wire],
              ['symbol', theme.schematic.symbol],
              ['selection', theme.schematic.selection],
              ['F.Cu', theme.board.layers['F.Cu'] ?? '#888'],
              ['B.Cu', theme.board.layers['B.Cu'] ?? '#888'],
            ] as Array<[string, string]>
          ).map(([name, colour]) => (
            <span key={name} className="h-4 w-6 rounded-sm border" style={{ background: colour }} />
          ))}
          <span className="ms-2 text-xs text-muted-foreground">
            {t('pcbPrefs.contrast', { passing, total: report.length })}
          </span>
        </div>
      </div>
    );
  };

  const toggle = (label: string, value: boolean, apply: (next: boolean) => void) => (
    <label className={labelClass}>
      <span>{label}</span>
      <input
        type="checkbox"
        checked={value}
        onChange={(event) => apply(event.target.checked)}
        className="h-4 w-4"
      />
    </label>
  );

  const number = (
    label: string,
    value: number,
    apply: (next: number) => void,
    step: number,
    min: number,
    max: number,
  ) => {
    const id = `${uid}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    return (
      <label htmlFor={id} className={labelClass}>
        <span>{label}</span>
        <NumericInput
          id={id}
          value={value}
          step={step}
          min={min}
          max={max}
          onChange={apply}
          className="h-8 w-24 rounded-md border bg-background px-2 text-sm"
        />
      </label>
    );
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3">
      <div className="mx-auto grid max-w-5xl gap-3 lg:grid-cols-2">
        <section className={sectionClass} aria-label={t('pcbPrefs.keymap')}>
          <h3 className="text-sm font-semibold">{t('pcbPrefs.keymap')}</h3>
          <label className={labelClass}>
            <span>{t('pcbPrefs.preset')}</span>
            <select
              aria-label={t('pcbPrefs.preset')}
              className={selectClass}
              value={preferences.keymapPreset}
              onChange={(event) =>
                patch({ keymapPreset: event.target.value as PcbPreferences['keymapPreset'] })
              }
            >
              <option value="dockflow">Dockflow</option>
              <option value="kicad">KiCad</option>
            </select>
          </label>
          <p className="text-xs text-muted-foreground">{t('pcbPrefs.rebindHint')}</p>
          <p className="text-xs" role="status">
            {conflicts.length === 0
              ? t('pcbPrefs.noConflicts')
              : conflicts
                  .map(
                    (conflict) =>
                      `${formatBinding(conflict.binding)} (${conflict.editor}): ${conflict.commandIds.join(', ')}`,
                  )
                  .join('; ')}
          </p>
          {themeSelect(
            t('pcbPrefs.schematicTheme'),
            preferences.schematicTheme,
            (themeId) => patch({ schematicTheme: themeId }),
            t('pcbPrefs.schematicTheme'),
          )}
          {themeSelect(
            t('pcbPrefs.boardTheme'),
            preferences.boardTheme,
            (themeId) => patch({ boardTheme: themeId }),
            t('pcbPrefs.boardTheme'),
          )}
        </section>

        <section className={sectionClass} aria-label={t('pcbPrefs.canvas')}>
          <h3 className="text-sm font-semibold">{t('pcbPrefs.canvas')}</h3>
          {(['schematic', 'pcb', 'symbol', 'footprint'] as const).map((editor) =>
            number(
              `${t('pcbPrefs.grid')} — ${PCB_EDITORS.find((e) => e.id === editor)?.label ?? editor} (${preferences.unit})`,
              gridSpacingInUnit(preferences.gridMm[editor] ?? 1.27, preferences.unit),
              (next) =>
                patch({
                  gridMm: { ...preferences.gridMm, [editor]: gridStepMm(next, preferences.unit) },
                }),
              preferences.unit === 'mil' ? 1 : 0.01,
              preferences.unit === 'mil' ? 0.4 : 0.01,
              preferences.unit === 'mil' ? 1000 : 25.4,
            ),
          )}
          <label className={labelClass}>
            <span>{t('pcbCanvas.gridStyle')}</span>
            <select
              aria-label={t('pcbCanvas.gridStyle')}
              className={selectClass}
              value={preferences.gridStyle}
              onChange={(event) =>
                patch({ gridStyle: event.target.value as PcbPreferences['gridStyle'] })
              }
            >
              <option value="dots">{t('pcbCanvas.dots')}</option>
              <option value="lines">{t('pcbCanvas.lines')}</option>
            </select>
          </label>
          {toggle(t('pcbCanvas.showGrid'), preferences.showGrid, (v) => patch({ showGrid: v }))}
          {toggle(t('pcbCanvas.showRulers'), preferences.showRulers, (v) =>
            patch({ showRulers: v }),
          )}
          {toggle(t('pcbPrefs.snapGrid'), preferences.snapToGrid, (v) => patch({ snapToGrid: v }))}
          {toggle(t('pcbPrefs.snapPins'), preferences.snapToPins, (v) => patch({ snapToPins: v }))}
          <label className={labelClass}>
            <span>{t('pcbPrefs.cursor')}</span>
            <select
              aria-label={t('pcbPrefs.cursor')}
              className={selectClass}
              value={preferences.cursor}
              onChange={(event) =>
                patch({ cursor: event.target.value as PcbPreferences['cursor'] })
              }
            >
              <option value="crosshair">{t('pcbCanvas.cursorSmall')}</option>
              <option value="full-crosshair">{t('pcbCanvas.cursorFull')}</option>
              <option value="dot">{t('pcbCanvas.cursorDot')}</option>
              <option value="arrow">{t('pcbCanvas.cursorArrow')}</option>
            </select>
          </label>
          {number(
            t('pcbPrefs.selectionWidth'),
            preferences.selectionWidth,
            (v) => patch({ selectionWidth: v }),
            0.25,
            0.5,
            4,
          )}
          <div className={labelClass}>
            <span>{t('pcbPrefs.textFont')}</span>
            <Input
              aria-label={t('pcbPrefs.textFont')}
              className="h-8 w-44"
              value={preferences.textFont}
              onChange={(event) => patch({ textFont: event.target.value })}
            />
          </div>
          {number(
            t('pcbPrefs.fontScale'),
            preferences.fontScale,
            (v) => patch({ fontScale: v }),
            0.05,
            0.8,
            1.6,
          )}
        </section>

        <section className={sectionClass} aria-label={t('pcbPrefs.input')}>
          <h3 className="text-sm font-semibold">{t('pcbPrefs.input')}</h3>
          <label className={labelClass}>
            <span>{t('pcbPrefs.wheel')}</span>
            <select
              aria-label={t('pcbPrefs.wheel')}
              className={selectClass}
              value={preferences.wheelAction}
              onChange={(event) =>
                patch({ wheelAction: event.target.value as PcbPreferences['wheelAction'] })
              }
            >
              <option value="zoom">{t('pcbPrefs.wheelZoom')}</option>
              <option value="pan">{t('pcbPrefs.wheelPan')}</option>
            </select>
          </label>
          {toggle(t('pcbPrefs.pinchZoom'), preferences.pinchZoom, (v) => patch({ pinchZoom: v }))}
          {toggle(t('pcbPrefs.twoFingerPan'), preferences.twoFingerPan, (v) =>
            patch({ twoFingerPan: v }),
          )}
          {toggle(t('pcbPrefs.touch'), preferences.touchEnabled, (v) => patch({ touchEnabled: v }))}
          {number(
            t('pcbPrefs.touchTargets'),
            preferences.touchTargetScale,
            (v) => patch({ touchTargetScale: v }),
            0.25,
            1,
            2.5,
          )}
          <label className={labelClass}>
            <span>{t('pcbPrefs.reducedMotion')}</span>
            <select
              aria-label={t('pcbPrefs.reducedMotion')}
              className={selectClass}
              value={preferences.reducedMotion}
              onChange={(event) =>
                patch({ reducedMotion: event.target.value as PcbPreferences['reducedMotion'] })
              }
            >
              <option value="system">{t('pcbPrefs.motionSystem')}</option>
              <option value="reduce">{t('pcbPrefs.motionReduce')}</option>
              <option value="full">{t('pcbPrefs.motionFull')}</option>
            </select>
          </label>
          {toggle(t('pcbPrefs.announceSelection'), preferences.announceSelection, (v) =>
            patch({ announceSelection: v }),
          )}
          {toggle(t('pcbPrefs.announceMarkers'), preferences.announceMarkers, (v) =>
            patch({ announceMarkers: v }),
          )}
        </section>

        <section className={sectionClass} aria-label={t('pcbPrefs.units')}>
          <h3 className="text-sm font-semibold">{t('pcbPrefs.units')}</h3>
          <label className={labelClass}>
            <span>{t('pcbPrefs.unit')}</span>
            <select
              aria-label={t('pcbPrefs.unit')}
              className={selectClass}
              value={preferences.unit}
              onChange={(event) => patch({ unit: event.target.value as PcbPreferences['unit'] })}
            >
              <option value="mm">mm</option>
              <option value="mil">mil</option>
              <option value="inch">inch</option>
            </select>
          </label>
          {number(
            t('pcbPrefs.decimals'),
            preferences.decimals,
            (v) => patch({ decimals: Math.round(v) }),
            1,
            0,
            6,
          )}
          <p className="text-xs text-muted-foreground">
            {formatMeasurement(25.4, preferences.unit, i18n.language, preferences.decimals)}
            {' · '}
            {formatMeasurement(1.27, preferences.unit, i18n.language, preferences.decimals)}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onChange({ ...DEFAULT_PCB_PREFERENCES })}
          >
            {t('pcbPrefs.reset')}
          </Button>
        </section>

        <section className={`${sectionClass} lg:col-span-2`} aria-label={t('pcbPrefs.help')}>
          <h3 className="text-sm font-semibold">{t('pcbPrefs.help')}</h3>
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('pcbPrefs.searchCommands')}
            aria-label={t('pcbPrefs.searchCommands')}
          />
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-start text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th className="py-1 pe-2 font-medium">{t('pcbPrefs.command')}</th>
                  <th className="py-1 pe-2 font-medium">{t('pcbPrefs.editor')}</th>
                  <th className="py-1 font-medium">{t('pcbPrefs.binding')}</th>
                </tr>
              </thead>
              <tbody>
                {visibleCommands.map((command) => {
                  const entry = bindingById.get(command.id);
                  return (
                    <tr key={command.id} className="border-t">
                      <td className="py-1 pe-2">
                        {command.label}
                        <span className="block text-xs text-muted-foreground">
                          {command.description}
                        </span>
                      </td>
                      <td className="py-1 pe-2 text-muted-foreground">{command.editor}</td>
                      <td className="py-1">
                        {entry?.binding ? formatBinding(entry.binding) : '—'}
                        {entry?.source === 'override' ? ' *' : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-wrap gap-3 text-sm">
            {PCB_HELP_TOPICS.map((topic) => (
              <li key={topic.id}>
                <a
                  className="text-primary underline-offset-2 hover:underline"
                  href={topic.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {topic.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
