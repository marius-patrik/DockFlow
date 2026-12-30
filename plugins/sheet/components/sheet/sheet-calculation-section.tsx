import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import type { SheetCalculation, SheetWorkbook } from '@/lib/sheet-model';

const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';
const rowCls = 'flex items-center justify-between gap-2 px-1 text-xs';

interface Stats {
  calculated: number;
  changed: number;
  errors: { sheet: string; ref: string; error: string }[];
  volatile: number;
  skippedDataTables: number;
  circular: string[];
  iterations: number;
  converged: boolean;
  durationMs: number;
}
interface Status {
  formulaCells: number;
  dirty: unknown[];
  volatile: string[];
  circular: string[];
  externalLinks: string[];
  needsCalculation: boolean;
}
interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  setSettings: (
    workbook: SheetWorkbook,
    patch: Partial<SheetCalculation>,
  ) => Promise<{ workbook: SheetWorkbook; settings: SheetCalculation }>;
  status: (workbook: SheetWorkbook) => Promise<Status>;
  calculate: (
    workbook: SheetWorkbook,
    scope: 'workbook' | 'sheet' | 'full',
  ) => Promise<{ workbook: SheetWorkbook; stats: Stats }>;
}

/**
 * Formulas > Calculation for the Sheet sidebar (slice 19): calculation
 * options, Calculate Now/Sheet/full recalc, iterative settings,
 * precision as displayed, 1904 date system and external-link update
 * policy. Calculation runs server-side; this renders settings/stats.
 */
export function SheetCalculationSection(props: Props) {
  const { t } = useTranslation();
  const [stats, setStats] = useState<Stats | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [settings, setSettingsState] = useState<SheetCalculation | null>(null);

  const run = (action: (wb: SheetWorkbook) => Promise<void>) => {
    const wb = props.snapshot();
    if (!wb) return;
    if (!settings) setSettingsState(wb.calculation);
    fireAndForget(
      'run sheet calculation action',
      (async () => {
        try {
          await action(wb);
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };
  const patch = (next: Partial<SheetCalculation>) =>
    run(async (wb) => {
      const result = await props.setSettings(wb, next);
      props.apply(result.workbook);
      setSettingsState(result.settings);
    });
  const current = settings ?? props.snapshot()?.calculation;
  const check = (label: string, value: boolean, onChange: (v: boolean) => void) => (
    <label className={rowCls}>
      <span>{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.calculation.title')}</p>
      <label className={rowCls}>
        <span>{t('sheet.calculation.options')}</span>
        <select
          className="rounded-md border bg-transparent px-1 py-1 text-xs"
          value={current?.mode ?? 'auto'}
          onChange={(e) => patch({ mode: e.target.value as SheetCalculation['mode'] })}
        >
          <option value="auto">{t('sheet.calculation.auto')}</option>
          <option value="autoExceptDataTables">
            {t('sheet.calculation.autoExceptDataTables')}
          </option>
          <option value="manual">{t('sheet.calculation.manual')}</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-1 px-1">
        {(['workbook', 'sheet', 'full'] as const).map((scope) => (
          <Button
            variant="outline"
            size="sm"
            key={scope}
            type="button"
            className={btnCls}
            onClick={() =>
              run(async (wb) => {
                const result = await props.calculate(wb, scope);
                props.apply(result.workbook);
                setStats(result.stats);
              })
            }
          >
            {t(
              scope === 'workbook'
                ? 'sheet.calculation.calculateNow'
                : scope === 'sheet'
                  ? 'sheet.calculation.calculateSheet'
                  : 'sheet.calculation.calculateFull',
            )}
          </Button>
        ))}
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run(async (wb) => setStatus(await props.status(wb)))}
        >
          {t('sheet.calculation.status')}
        </Button>
      </div>
      {current &&
        check(t('sheet.calculation.iterate'), current.iterate, (v) => patch({ iterate: v }))}
      <div className={rowCls}>
        <span>{t('sheet.calculation.maxIterations')}</span>
        <NumericInput
          className="h-7 w-20 px-1 text-xs"
          min={1}
          max={32767}
          step={1}
          aria-label={t('sheet.calculation.maxIterations')}
          value={current?.maxIterations ?? 100}
          onChange={(maxIterations) => patch({ maxIterations })}
        />
      </div>
      <div className={rowCls}>
        <span>{t('sheet.calculation.maxChange')}</span>
        <NumericInput
          className="h-7 w-20 px-1 text-xs"
          min={0}
          step={0.0001}
          aria-label={t('sheet.calculation.maxChange')}
          value={current?.maxChange ?? 0.001}
          onChange={(maxChange) => patch({ maxChange })}
        />
      </div>
      {current &&
        check(t('sheet.calculation.precisionAsDisplayed'), current.precisionAsDisplayed, (v) =>
          patch({ precisionAsDisplayed: v }),
        )}
      {current &&
        check(t('sheet.calculation.date1904'), current.date1904, (v) => patch({ date1904: v }))}
      <label className={rowCls}>
        <span>{t('sheet.calculation.externalLinkUpdate')}</span>
        <select
          className="rounded-md border bg-transparent px-1 py-1 text-xs"
          value={current?.externalLinkUpdate ?? 'auto'}
          onChange={(e) =>
            patch({ externalLinkUpdate: e.target.value as SheetCalculation['externalLinkUpdate'] })
          }
        >
          <option value="auto">{t('sheet.calculation.externalAuto')}</option>
          <option value="manual">{t('sheet.calculation.externalManual')}</option>
          <option value="never">{t('sheet.calculation.externalNever')}</option>
        </select>
      </label>
      {status && (
        <p className="px-1 text-xs">
          {t('sheet.calculation.statusLine', {
            formulas: status.formulaCells,
            dirty: status.dirty.length,
            volatile: status.volatile.length,
            circular: status.circular.length,
            links: status.externalLinks.length,
          })}
          {status.needsCalculation ? ` — ${t('sheet.calculation.needsCalculation')}` : ''}
        </p>
      )}
      {stats && (
        <p className="px-1 text-xs">
          {t('sheet.calculation.statsLine', {
            calculated: stats.calculated,
            changed: stats.changed,
            errors: stats.errors.length,
            iterations: stats.iterations,
            ms: stats.durationMs,
          })}
          {stats.circular.length && !stats.converged
            ? ` — ${t('sheet.calculation.notConverged')}`
            : ''}
        </p>
      )}
    </div>
  );
}
