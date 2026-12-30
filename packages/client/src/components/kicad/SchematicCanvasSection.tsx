import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { coordinateReadout } from '@/lib/kicad/coordinate-readout';
import type { PcbPreferences } from '@/lib/kicad/customisation';
import type { SchematicView } from '@/lib/kicad/schematic-editor/schematic-view';
import { zoomPercent } from '@/lib/kicad/zoom-percent';

/**
 * Canvas section (slice 42): grid style/visibility, rulers, cursor
 * style, snap toggle, relative-origin set/reset and the absolute +
 * relative coordinate readout with zoom percentage. Preferences
 * persist per account through the panel's updatePreferences.
 */
export function SchematicCanvasSection({
  preferences,
  onPreferencesChange,
  cursor,
  relativeOrigin,
  onSetOrigin,
  onResetOrigin,
  view,
}: {
  preferences: PcbPreferences;
  onPreferencesChange: (next: PcbPreferences) => void;
  cursor: [number, number];
  relativeOrigin: [number, number];
  onSetOrigin: () => void;
  onResetOrigin: () => void;
  view: SchematicView;
}) {
  const { t } = useTranslation();
  const patch = (partial: Partial<PcbPreferences>) =>
    onPreferencesChange({ ...preferences, ...partial });
  const readout = coordinateReadout(
    { x: cursor[0], y: cursor[1] },
    { x: relativeOrigin[0], y: relativeOrigin[1] },
  );
  const selectClass = 'h-7 rounded-md border bg-background px-1 text-xs';
  const rowClass = 'flex items-center justify-between gap-2 text-xs';
  const toggle = (label: string, value: boolean, apply: (next: boolean) => void) => (
    <label className={rowClass}>
      <span>{label}</span>
      <input
        type="checkbox"
        checked={value}
        onChange={(event) => apply(event.target.checked)}
        className="h-4 w-4"
      />
    </label>
  );

  return (
    <section className="space-y-2 border-t pt-2">
      <h3 className="text-xs font-medium">{t('pcbCanvas.title')}</h3>
      <label className={rowClass}>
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
      {toggle(t('pcbCanvas.showRulers'), preferences.showRulers, (v) => patch({ showRulers: v }))}
      {toggle(t('pcbCanvas.snap'), preferences.snapToGrid, (v) => patch({ snapToGrid: v }))}
      <label className={rowClass}>
        <span>{t('pcbPrefs.cursor')}</span>
        <select
          aria-label={t('pcbPrefs.cursor')}
          className={selectClass}
          value={preferences.cursor}
          onChange={(event) => patch({ cursor: event.target.value as PcbPreferences['cursor'] })}
        >
          <option value="crosshair">{t('pcbCanvas.cursorSmall')}</option>
          <option value="full-crosshair">{t('pcbCanvas.cursorFull')}</option>
          <option value="dot">{t('pcbCanvas.cursorDot')}</option>
          <option value="arrow">{t('pcbCanvas.cursorArrow')}</option>
        </select>
      </label>
      <div className="flex gap-1">
        <Button size="sm" variant="outline" className="h-7 flex-1 text-xs" onClick={onSetOrigin}>
          {t('pcbCanvas.setOrigin')}
        </Button>
        <Button size="sm" variant="outline" className="h-7 flex-1 text-xs" onClick={onResetOrigin}>
          {t('pcbCanvas.resetOrigin')}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground" role="status">
        {t('pcbCanvas.absolute')} {readout.absolute.x.toFixed(2)}, {readout.absolute.y.toFixed(2)} ·{' '}
        {t('pcbCanvas.relative')} {readout.relative.x.toFixed(2)}, {readout.relative.y.toFixed(2)} ·{' '}
        {t('pcbCanvas.zoom', { percent: Math.round(zoomPercent(view)) })}
      </p>
      <p className="text-xs text-muted-foreground">{t('pcbCanvas.hint')}</p>
    </section>
  );
}
