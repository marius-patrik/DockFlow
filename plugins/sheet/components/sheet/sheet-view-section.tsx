import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { SheetWorkbook } from '@/lib/sheet-model';

const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';
const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';

export type ViewAction =
  | 'setViewMode'
  | 'setViewToggles'
  | 'setZoom'
  | 'zoomToSelection'
  | 'freezePanes'
  | 'splitWindow'
  | 'removeSplit'
  | 'addCustomView'
  | 'showCustomView'
  | 'deleteCustomView'
  | 'createSheetView'
  | 'applySheetView'
  | 'exitSheetView'
  | 'keepSheetView'
  | 'deleteSheetView'
  | 'newWindow'
  | 'arrangeWindows'
  | 'setWindowHidden'
  | 'switchWindow'
  | 'setSideBySide'
  | 'resetWindowPosition'
  | 'pageBreakPreview'
  | 'navigationPane'
  | 'selectionSummary';

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  run: (action: ViewAction, workbook: SheetWorkbook, input: object) => Promise<unknown>;
}

/** View sidebar: workbook views, Show, zoom, freeze/split, windows (slice 23). */
export function SheetViewSection({ snapshot, apply, run }: Props) {
  const { t } = useTranslation();
  const [selection, setSelection] = useState('A1:B10');
  const [viewName, setViewName] = useState('');
  const [layout, setLayout] = useState('tiled');
  const [pages, setPages] = useState<{ page: number; range: string }[] | null>(null);
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const workbook = snapshot();
  const sheetId = workbook?.view.activeSheetId ?? workbook?.sheetOrder[0] ?? 'sheet-1';
  const sheet = workbook?.sheets[sheetId];
  const zoom = workbook?.view.zooms[sheetId] ?? 100;

  const act = async (action: ViewAction, input: object, applyResult = true) => {
    const wb = snapshot();
    if (!wb) return null;
    try {
      const result = (await run(action, wb, input)) as { workbook?: SheetWorkbook } | null;
      if (applyResult && result?.workbook) apply(result.workbook);
      return result;
    } catch (error) {
      toast.add({ type: 'error', title: error instanceof Error ? error.message : 'View failed' });
      return null;
    }
  };
  const toggle = (label: string, value: boolean, input: object) => (
    <label className="flex items-center gap-1 px-1 pt-1 text-xs">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) =>
          act('setViewToggles', {
            sheetId,
            ...Object.fromEntries(Object.entries(input).map(([k]) => [k, e.target.checked])),
          })
        }
      />
      {label}
    </label>
  );

  return (
    <section>
      <h3 className={headCls}>{t('sheet.view.title')}</h3>
      <div className="flex flex-wrap gap-1 px-1 pt-1">
        {(['normal', 'pageBreakPreview', 'pageLayout'] as const).map((mode) => (
          <Button
            variant="outline"
            size="sm"
            key={mode}
            type="button"
            className={btnCls}
            aria-pressed={workbook?.view.mode === mode}
            onClick={() => act('setViewMode', { mode, sheetId })}
          >
            {t(`sheet.view.mode.${mode}`)}
          </Button>
        ))}
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={async () => {
            const next = !workbook?.view.fullScreen;
            if (next)
              await document.documentElement.requestFullscreen().catch((error) => {
                ignoreCaughtError(
                  'enter sheet fullscreen',
                  error,
                  'fullscreen can be denied; the view toggle still applies',
                );
              });
            else if (document.fullscreenElement)
              await document.exitFullscreen().catch((error) => {
                ignoreCaughtError(
                  'exit sheet fullscreen',
                  error,
                  'fullscreen may already have exited; the view toggle still applies',
                );
              });
            fireAndForget('apply sheet view toggles', act('setViewToggles', { fullScreen: next }));
          }}
        >
          {t('sheet.view.fullScreen')}
        </Button>
      </div>
      {(
        [
          ['ruler', workbook?.view.showRuler ?? true, 'showRuler'],
          ['gridlines', sheet?.pageSetup.showGridLines ?? true, 'showGridLines'],
          ['formulaBar', workbook?.view.showFormulaBar ?? true, 'showFormulaBar'],
          ['headings', sheet?.pageSetup.showHeadings ?? true, 'showHeadings'],
          ['navigationPane', workbook?.view.showNavigationPane ?? false, 'showNavigationPane'],
          ['focusCell', workbook?.view.focusCell ?? false, 'focusCell'],
        ] as const
      ).map(([label, value, key]) => (
        <span key={key}>{toggle(t(`sheet.view.${label}`), value, { [key]: true })}</span>
      ))}
      {workbook?.view.showNavigationPane && (
        <ul className="px-1 pt-1 text-xs text-muted-foreground">
          {workbook.sheetOrder.map((id) => (
            <li key={id}>
              {workbook.sheets[id]?.name}
              {(workbook.sheets[id]?.tables ?? []).map((table) => ` · ${table.name}`)}
            </li>
          ))}
          {workbook.definedNames.map((d) => (
            <li key={d.name}>{d.name}</li>
          ))}
        </ul>
      )}

      <h4 className={headCls}>{t('sheet.view.zoom')}</h4>
      <div className="flex items-center gap-1 px-1 pt-1">
        <input
          type="range"
          min={10}
          max={400}
          step={10}
          value={zoom}
          aria-label={t('sheet.view.zoom')}
          onChange={(e) => act('setZoom', { sheetId, zoom: Number(e.target.value) })}
        />
        <span className="text-xs">{zoom}%</span>
        <CustomZoomInput
          zoom={zoom}
          label={t('sheet.view.zoom')}
          onZoom={(next) => act('setZoom', { sheetId, zoom: next })}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => act('setZoom', { sheetId, zoom: 100 })}
        >
          100%
        </Button>
      </div>
      <ZoomPresets onZoom={(next) => act('setZoom', { sheetId, zoom: next })} />
      <div className="px-1 pt-1">
        <input
          className={inputCls}
          value={selection}
          onChange={(e) => setSelection(e.target.value)}
          aria-label={t('sheet.view.selection')}
        />
      </div>
      <div className="flex flex-wrap gap-1 px-1 pt-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            act('zoomToSelection', {
              sheetId,
              selection,
              viewportWidth: window.innerWidth,
              viewportHeight: window.innerHeight,
            })
          }
        >
          {t('sheet.view.zoomToSelection')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={async () => {
            const r = (await act('selectionSummary', { sheetId, selection }, false)) as Record<
              string,
              unknown
            > | null;
            if (r) setSummary(r);
          }}
        >
          {t('sheet.view.selectionSummary')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={async () => {
            const r = (await act('pageBreakPreview', { sheetId }, false)) as {
              pages: typeof pages;
            } | null;
            if (r) setPages(r.pages);
          }}
        >
          {t('sheet.view.pageBreaks')}
        </Button>
      </div>
      {summary && (
        <p className="px-1 pt-1 text-xs text-muted-foreground">
          {t('sheet.view.summaryLine', {
            count: Number(summary.count ?? 0),
            sum: String(summary.sum),
            average: summary.average === null ? '—' : String(summary.average),
          })}
        </p>
      )}
      {pages && (
        <ul className="px-1 pt-1 text-xs text-muted-foreground">
          {pages.map((p) => (
            <li key={p.page}>
              {t('sheet.view.page', { page: p.page })}: {p.range}
            </li>
          ))}
        </ul>
      )}

      <h4 className={headCls}>{t('sheet.view.window')}</h4>
      <div className="flex flex-wrap gap-1 px-1 pt-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => act('freezePanes', { sheetId, kind: 'topRow' })}
        >
          {t('sheet.view.freezeTopRow')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => act('freezePanes', { sheetId, kind: 'firstColumn' })}
        >
          {t('sheet.view.freezeFirstColumn')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            act('freezePanes', { sheetId, kind: 'custom', ref: selection.split(':')[0] })
          }
        >
          {t('sheet.view.freezePanes')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => act('freezePanes', { sheetId, kind: 'none' })}
        >
          {t('sheet.view.unfreeze')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => act('splitWindow', { sheetId, ref: selection.split(':')[0] })}
        >
          {t('sheet.view.split')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => act('removeSplit', { sheetId })}
        >
          {t('sheet.view.removeSplit')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => act('newWindow', { sheetId })}
        >
          {t('sheet.view.newWindow')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => act('setSideBySide', { enabled: true, synchronousScrolling: true })}
        >
          {t('sheet.view.sideBySide')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => act('resetWindowPosition', {})}
        >
          {t('sheet.view.resetPosition')}
        </Button>
      </div>
      <div className="flex gap-1 px-1 pt-1">
        <select
          className={inputCls}
          value={layout}
          onChange={(e) => setLayout(e.target.value)}
          aria-label={t('sheet.view.arrangeAll')}
        >
          {['tiled', 'horizontal', 'vertical', 'cascade'].map((l) => (
            <option key={l} value={l}>
              {t(`sheet.view.layout.${l}`)}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => act('arrangeWindows', { layout })}
        >
          {t('sheet.view.arrangeAll')}
        </Button>
      </div>
      <WindowList workbook={workbook} act={act} />
      <h4 className={headCls}>{t('sheet.view.customViews')}</h4>
      <div className="px-1 pt-1">
        <input
          className={inputCls}
          value={viewName}
          onChange={(e) => setViewName(e.target.value)}
          placeholder={t('sheet.view.viewName')}
          aria-label={t('sheet.view.viewName')}
        />
      </div>
      <div className="flex flex-wrap gap-1 px-1 pt-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            viewName &&
            act('addCustomView', {
              name: viewName,
              sheetId,
              includePrintSettings: true,
              includeHiddenRowsColsFilters: true,
            })
          }
        >
          {t('sheet.view.addCustomView')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => viewName && act('createSheetView', { name: viewName, sheetId })}
        >
          {t('sheet.view.createSheetView')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => act('exitSheetView', {})}
        >
          {t('sheet.view.exitSheetView')}
        </Button>
      </div>
      <ul className="px-1 pt-1 text-xs">
        {(workbook?.customViews ?? []).map((view) => (
          <li key={view.id} className="flex items-center gap-1 pt-1">
            <span className="min-w-0 flex-1 truncate">{view.name}</span>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() => act('showCustomView', { id: view.id })}
            >
              {t('sheet.view.show')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() => act('deleteCustomView', { id: view.id })}
            >
              {t('sheet.view.delete')}
            </Button>
          </li>
        ))}
        {(workbook?.sheetViews ?? []).map((view) => (
          <li key={view.id} className="flex items-center gap-1 pt-1">
            <span className="min-w-0 flex-1 truncate">
              {view.name}
              {view.temporary ? ` (${t('sheet.view.temporary')})` : ''}
            </span>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() => act('applySheetView', { id: view.id })}
            >
              {t('sheet.view.enter')}
            </Button>
            {view.temporary && (
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={btnCls}
                onClick={() => act('keepSheetView', { id: view.id })}
              >
                {t('sheet.view.keep')}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() => act('deleteSheetView', { id: view.id })}
            >
              {t('sheet.view.delete')}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ZoomPresets({ onZoom }: { onZoom: (zoom: number) => void }) {
  return (
    <div className="flex flex-wrap gap-1 px-1 pt-1">
      {[50, 75, 100, 150, 200].map((preset) => (
        <Button
          variant="outline"
          size="sm"
          key={preset}
          type="button"
          className={btnCls}
          onClick={() => onZoom(preset)}
        >
          {preset}%
        </Button>
      ))}
    </div>
  );
}

/** Custom zoom percent (10–400, server-clamped); Enter or blur applies. */
function CustomZoomInput({
  zoom,
  label,
  onZoom,
}: {
  zoom: number;
  label: string;
  onZoom: (zoom: number) => void;
}) {
  return (
    <NumericInput
      min={10}
      max={400}
      step={1}
      unit="%"
      value={zoom}
      aria-label={label}
      className="h-7 w-16 px-1 text-xs"
      onChange={onZoom}
    />
  );
}

type Act = (action: ViewAction, input: object) => Promise<unknown>;
function WindowList({ workbook, act }: { workbook: SheetWorkbook | null; act: Act }) {
  const { t } = useTranslation();
  return (
    <ul className="px-1 pt-1 text-xs">
      {(workbook?.windows ?? []).map((win) => (
        <li key={win.id} className="flex items-center gap-1 pt-1">
          <span className="min-w-0 flex-1 truncate">
            {win.title}
            {win.hidden ? ` (${t('sheet.view.hidden')})` : ''}
          </span>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() => act('switchWindow', { id: win.id })}
          >
            {t('sheet.view.switch')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() => act('setWindowHidden', { id: win.id, hidden: !win.hidden })}
          >
            {win.hidden ? t('sheet.view.unhide') : t('sheet.view.hide')}
          </Button>
        </li>
      ))}
    </ul>
  );
}
