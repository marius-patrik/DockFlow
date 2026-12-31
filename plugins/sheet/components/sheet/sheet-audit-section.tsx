import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SheetWorkbook } from '../../functions/sheet-model';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

interface AuditRow {
  sheet: string;
  ref: string;
  formula?: string | null;
  value: string | number | boolean | null;
  error?: string;
  level?: number;
}
interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  trace: (
    workbook: SheetWorkbook,
    ref: string,
    direction: 'precedents' | 'dependents',
  ) => Promise<{ rows: AuditRow[] }>;
  errorCheck: (
    workbook: SheetWorkbook,
  ) => Promise<{ findings: { sheet: string; ref: string; kind: string; detail: string }[] }>;
  evaluate: (
    workbook: SheetWorkbook,
    ref: string,
  ) => Promise<{ steps: { expression: string; value: unknown; error?: string }[] }>;
  addWatch: (
    workbook: SheetWorkbook,
    ref: string,
  ) => Promise<{ workbook: SheetWorkbook; watches: AuditRow[] }>;
  removeWatch: (
    workbook: SheetWorkbook,
    ref: string,
  ) => Promise<{ workbook: SheetWorkbook; watches: AuditRow[] }>;
  setShowFormulas: (workbook: SheetWorkbook, show: boolean) => Promise<{ workbook: SheetWorkbook }>;
}

/**
 * Formulas > Formula Auditing for the Sheet sidebar (slice 18): trace
 * precedents/dependents, error checking, evaluate steps, Watch Window
 * and Show Formulas. Auditing runs server-side; this renders results.
 * Remove Arrows clears the trace list (the sidebar audit state).
 */
export function SheetAuditSection(props: Props) {
  const { t } = useTranslation();
  const [ref, setRef] = useState('A1');
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [findings, setFindings] = useState<
    { sheet: string; ref: string; kind: string; detail: string }[]
  >([]);
  const [steps, setSteps] = useState<{ expression: string; value: unknown; error?: string }[]>([]);
  const [watches, setWatches] = useState<AuditRow[]>([]);
  const [showFormulas, setShowFormulasState] = useState(false);

  const run = (action: (wb: SheetWorkbook) => Promise<void>) => {
    const wb = props.snapshot();
    if (!wb) return;
    fireAndForget(
      'run sheet audit action',
      (async () => {
        try {
          await action(wb);
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };
  const fmt = (row: AuditRow) =>
    `${row.sheet}!${row.ref}${row.level ? ` (L${row.level})` : ''} = ${row.error ?? String(row.value ?? '')}${row.formula ? `  ${row.formula}` : ''}`;

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.audit.title')}</p>
      <Input
        className={inputCls}
        value={ref}
        onChange={(e) => setRef(e.target.value)}
        placeholder={t('sheet.audit.refPlaceholder')}
        aria-label={t('sheet.audit.refPlaceholder')}
      />
      <div className="flex flex-wrap gap-1 px-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run(async (wb) => setRows((await props.trace(wb, ref, 'precedents')).rows))
          }
        >
          {t('sheet.audit.tracePrecedents')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run(async (wb) => setRows((await props.trace(wb, ref, 'dependents')).rows))
          }
        >
          {t('sheet.audit.traceDependents')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => {
            setRows([]);
            setSteps([]);
          }}
        >
          {t('sheet.audit.removeArrows')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run(async (wb) => setFindings((await props.errorCheck(wb)).findings))}
        >
          {t('sheet.audit.errorCheck')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run(async (wb) => setSteps((await props.evaluate(wb, ref)).steps))}
        >
          {t('sheet.audit.evaluate')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run(async (wb) => {
              const next = !showFormulas;
              const result = await props.setShowFormulas(wb, next);
              props.apply(result.workbook);
              setShowFormulasState(next);
            })
          }
        >
          {t('sheet.audit.showFormulas')}
        </Button>
      </div>
      {rows.length > 0 && (
        <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto px-1 text-xs">
          {rows.map((row) => (
            <span key={`${row.sheet}!${row.ref}`} className="truncate">
              {fmt(row)}
            </span>
          ))}
        </div>
      )}
      {steps.length > 0 && (
        <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto px-1 text-xs">
          {steps.map((step) => (
            <span key={step.expression} className="truncate">
              {step.expression} = {step.error ?? String(step.value ?? '')}
            </span>
          ))}
        </div>
      )}
      {findings.length > 0 && (
        <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto px-1 text-xs">
          {findings.map((finding) => (
            <Button
              variant="ghost"
              size="default"
              key={`${finding.sheet}!${finding.ref}-${finding.kind}-${finding.detail}`}
              type="button"
              className="truncate text-start hover:bg-accent"
              onClick={() => setRef(`${finding.sheet}!${finding.ref}`)}
            >
              {finding.sheet}!{finding.ref} [{finding.kind}] {finding.detail}
            </Button>
          ))}
        </div>
      )}
      <p className={headCls}>{t('sheet.audit.watchWindow')}</p>
      <div className="flex flex-wrap gap-1 px-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run(async (wb) => {
              const result = await props.addWatch(wb, ref);
              props.apply(result.workbook);
              setWatches(result.watches);
            })
          }
        >
          {t('sheet.audit.addWatch')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run(async (wb) => {
              const result = await props.removeWatch(wb, ref);
              props.apply(result.workbook);
              setWatches(result.watches);
            })
          }
        >
          {t('sheet.audit.removeWatch')}
        </Button>
      </div>
      {watches.length > 0 && (
        <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto px-1 text-xs">
          {watches.map((row) => (
            <span key={`${row.sheet}!${row.ref}`} className="truncate">
              {fmt(row)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
