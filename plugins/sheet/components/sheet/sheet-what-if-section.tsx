import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SheetScenario, SheetWorkbook } from '../../functions/sheet-model';

const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';
const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  goalSeek: (
    workbook: SheetWorkbook,
    input: { setCell: string; toValue: number; byChangingCell: string },
  ) => Promise<{ workbook: SheetWorkbook; found: boolean; changingValue: number }>;
  dataTable: (
    workbook: SheetWorkbook,
    input: {
      resultCell: string;
      destination: string;
      rowInputCell?: string | undefined;
      columnInputCell?: string | undefined;
      rowValues?: number[] | undefined;
      columnValues?: number[] | undefined;
    },
  ) => Promise<{ workbook: SheetWorkbook; cells: number }>;
  upsertScenario: (
    workbook: SheetWorkbook,
    scenario: SheetScenario,
  ) => Promise<{ workbook: SheetWorkbook }>;
  showScenario: (workbook: SheetWorkbook, id: string) => Promise<{ workbook: SheetWorkbook }>;
  deleteScenario: (workbook: SheetWorkbook, id: string) => Promise<{ workbook: SheetWorkbook }>;
  scenarioSummary: (
    workbook: SheetWorkbook,
    resultCells: string[],
  ) => Promise<{ workbook: SheetWorkbook; sheetName: string }>;
  consolidate: (
    workbook: SheetWorkbook,
    input: {
      function: 'sum' | 'average' | 'count' | 'max' | 'min' | 'product' | 'stdDev' | 'var';
      references: string[];
      destination: string;
      topRow: boolean;
      leftColumn: boolean;
      createLinks: boolean;
    },
  ) => Promise<{ workbook: SheetWorkbook; rows: number; columns: number }>;
  flashFill: (input: {
    examples: { source: string; filled: string }[];
    sources: string[];
  }) => Promise<{ values: (string | null)[]; pattern: string; matched: number }>;
}

const numbers = (text: string): number[] =>
  text
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isFinite(n));

/**
 * Data > What-If Analysis / Consolidate / Flash Fill sidebar section
 * (slice 20): Goal Seek, Data Table, Scenario Manager, Consolidate.
 * All computation runs server-side; this renders inputs/results.
 */
export function SheetWhatIfSection(props: Props) {
  const { t } = useTranslation();
  const [result, setResult] = useState('');
  const [setCell, setSetCell] = useState('');
  const [toValue, setToValue] = useState('');
  const [changingCell, setChangingCell] = useState('');
  const [tableResult, setTableResult] = useState('');
  const [tableDest, setTableDest] = useState('');
  const [rowInput, setRowInput] = useState('');
  const [rowValues, setRowValues] = useState('');
  const [colInput, setColInput] = useState('');
  const [colValues, setColValues] = useState('');
  const [scenarioName, setScenarioName] = useState('');
  const [scenarioCells, setScenarioCells] = useState('');
  const [consolidateRefs, setConsolidateRefs] = useState('');
  const [consolidateDest, setConsolidateDest] = useState('');
  const [flashExample, setFlashExample] = useState('');
  const [flashSources, setFlashSources] = useState('');

  const run = (action: (wb: SheetWorkbook) => Promise<void>) => {
    const wb = props.snapshot();
    if (!wb) return;
    fireAndForget(
      'run sheet what if action',
      (async () => {
        try {
          await action(wb);
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };
  const scenarios = props.snapshot()?.scenarios ?? [];

  return (
    <div className="flex flex-col gap-1">
      <div className={headCls}>{t('sheet.whatIf.title', 'What-If Analysis')}</div>
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.setCell', 'Set cell (e.g. B1)')}
        aria-label={t('sheet.whatIf.setCell', 'Set cell (e.g. B1)')}
        value={setCell}
        onChange={(e) => setSetCell(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.toValue', 'To value')}
        aria-label={t('sheet.whatIf.toValue', 'To value')}
        value={toValue}
        onChange={(e) => setToValue(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.byChangingCell', 'By changing cell (e.g. A1)')}
        aria-label={t('sheet.whatIf.byChangingCell', 'By changing cell (e.g. A1)')}
        value={changingCell}
        onChange={(e) => setChangingCell(e.target.value)}
      />
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          run(async (wb) => {
            const out = await props.goalSeek(wb, {
              setCell,
              toValue: Number(toValue),
              byChangingCell: changingCell,
            });
            props.apply(out.workbook);
            setResult(
              out.found
                ? t('sheet.whatIf.goalSeekFound', 'Solved: {{cell}} = {{value}}', {
                    cell: changingCell,
                    value: out.changingValue,
                  })
                : t('sheet.whatIf.goalSeekNotFound', 'Goal Seek could not find a solution'),
            );
          })
        }
      >
        {t('sheet.whatIf.goalSeek', 'Goal Seek')}
      </Button>

      <div className={headCls}>{t('sheet.whatIf.dataTable', 'Data Table')}</div>
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.resultCell', 'Result cell (e.g. B1)')}
        aria-label={t('sheet.whatIf.resultCell', 'Result cell (e.g. B1)')}
        value={tableResult}
        onChange={(e) => setTableResult(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.destination', 'Destination (e.g. D1)')}
        aria-label={t('sheet.whatIf.destination', 'Destination (e.g. D1)')}
        value={tableDest}
        onChange={(e) => setTableDest(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.rowInput', 'Row input cell + values (A2: 10, 20)')}
        aria-label={t('sheet.whatIf.rowInput', 'Row input cell + values (A2: 10, 20)')}
        value={rowInput}
        onChange={(e) => setRowInput(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.columnInput', 'Column input cell (e.g. A1)')}
        aria-label={t('sheet.whatIf.columnInput', 'Column input cell (e.g. A1)')}
        value={colInput}
        onChange={(e) => setColInput(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.columnValues', 'Column values (1, 2, 3)')}
        aria-label={t('sheet.whatIf.columnValues', 'Column values (1, 2, 3)')}
        value={colValues}
        onChange={(e) => setColValues(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.rowValues', 'Row values (10, 20)')}
        aria-label={t('sheet.whatIf.rowValues', 'Row values (10, 20)')}
        value={rowValues}
        onChange={(e) => setRowValues(e.target.value)}
      />
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          run(async (wb) => {
            const out = await props.dataTable(wb, {
              resultCell: tableResult,
              destination: tableDest,
              rowInputCell: rowInput || undefined,
              columnInputCell: colInput || undefined,
              rowValues: numbers(rowValues),
              columnValues: numbers(colValues),
            });
            props.apply(out.workbook);
            setResult(
              t('sheet.whatIf.dataTableDone', 'Data Table: {{cells}} cells', {
                cells: out.cells,
              }),
            );
          })
        }
      >
        {t('sheet.whatIf.createDataTable', 'Create Data Table')}
      </Button>

      <div className={headCls}>{t('sheet.whatIf.scenarios', 'Scenario Manager')}</div>
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.scenarioName', 'Scenario name')}
        aria-label={t('sheet.whatIf.scenarioName', 'Scenario name')}
        value={scenarioName}
        onChange={(e) => setScenarioName(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.scenarioCells', 'Changing cells (A1=10, B1=5)')}
        aria-label={t('sheet.whatIf.scenarioCells', 'Changing cells (A1=10, B1=5)')}
        value={scenarioCells}
        onChange={(e) => setScenarioCells(e.target.value)}
      />
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          run(async (wb) => {
            const changingCells = scenarioCells
              .split(',')
              .map((part) => part.trim())
              .filter(Boolean)
              .map((part) => {
                const [ref, raw] = part.split('=');
                const value = Number(raw);
                return {
                  ref: (ref ?? '').trim(),
                  value: Number.isFinite(value) ? value : (raw ?? '').trim(),
                };
              });
            const out = await props.upsertScenario(wb, {
              id: `scenario-${Date.now().toString(36)}`,
              name: scenarioName,
              sheetId: wb.sheetOrder[0] as string,
              changingCells,
              resultCells: [],
            });
            props.apply(out.workbook);
          })
        }
      >
        {t('sheet.whatIf.addScenario', 'Add Scenario')}
      </Button>
      {scenarios.map((scenario) => (
        <div key={scenario.id} className="flex items-center gap-1 px-1 text-xs">
          <span className="flex-1 truncate">{scenario.name}</span>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() =>
              run(async (wb) => props.apply((await props.showScenario(wb, scenario.id)).workbook))
            }
          >
            {t('sheet.whatIf.show', 'Show')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() =>
              run(async (wb) => props.apply((await props.deleteScenario(wb, scenario.id)).workbook))
            }
          >
            {t('sheet.whatIf.delete', 'Delete')}
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          run(async (wb) => {
            const out = await props.scenarioSummary(wb, []);
            props.apply(out.workbook);
            setResult(out.sheetName);
          })
        }
      >
        {t('sheet.whatIf.summary', 'Scenario Summary')}
      </Button>

      <div className={headCls}>{t('sheet.whatIf.consolidate', 'Consolidate')}</div>
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.references', 'References (A1:C3, A5:C6)')}
        aria-label={t('sheet.whatIf.references', 'References (A1:C3, A5:C6)')}
        value={consolidateRefs}
        onChange={(e) => setConsolidateRefs(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.destination', 'Destination (e.g. D1)')}
        aria-label={t('sheet.whatIf.destination', 'Destination (e.g. D1)')}
        value={consolidateDest}
        onChange={(e) => setConsolidateDest(e.target.value)}
      />
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          run(async (wb) => {
            const out = await props.consolidate(wb, {
              function: 'sum',
              references: consolidateRefs
                .split(',')
                .map((ref) => ref.trim())
                .filter(Boolean),
              destination: consolidateDest,
              topRow: true,
              leftColumn: true,
              createLinks: true,
            });
            props.apply(out.workbook);
            setResult(`${out.rows} × ${out.columns}`);
          })
        }
      >
        {t('sheet.whatIf.consolidateSum', 'Consolidate (Sum, labels, links)')}
      </Button>

      <div className={headCls}>{t('sheet.whatIf.flashFill', 'Flash Fill')}</div>
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.flashExample', 'Example (Ada Lovelace → Lovelace)')}
        aria-label={t('sheet.whatIf.flashExample', 'Example (Ada Lovelace → Lovelace)')}
        value={flashExample}
        onChange={(e) => setFlashExample(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.whatIf.flashSources', 'Sources, comma separated')}
        aria-label={t('sheet.whatIf.flashSources', 'Sources, comma separated')}
        value={flashSources}
        onChange={(e) => setFlashSources(e.target.value)}
      />
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          run(async () => {
            const [source, filled] = flashExample.split('→').map((part) => part.trim());
            const out = await props.flashFill({
              examples: [{ source: source ?? '', filled: filled ?? '' }],
              sources: flashSources
                .split(',')
                .map((part) => part.trim())
                .filter(Boolean),
            });
            setResult(`${out.pattern}: ${out.values.map((v) => v ?? '—').join(', ')}`);
          })
        }
      >
        {t('sheet.whatIf.flashFill', 'Flash Fill')}
      </Button>
      {result ? <div className="px-1 text-xs text-muted-foreground">{result}</div> : null}
    </div>
  );
}
