import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SheetWorkbook } from '../../functions/sheet-model';
import { BUILTIN_TABLE_STYLES } from '../../functions/sheet-styles';
import { listTables, type TableInfo, type TableTotalFunction } from '../../functions/sheet-tables';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

type Result = Promise<{ workbook: SheetWorkbook }>;

interface Props {
  snapshot: () => SheetWorkbook | null;
  peek: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  createTable: (
    workbook: SheetWorkbook,
    input: { range: string; hasHeaders: boolean; name?: string | undefined; styleId: string },
  ) => Result;
  renameTable: (workbook: SheetWorkbook, tableName: string, newName: string) => Result;
  resizeTable: (workbook: SheetWorkbook, tableName: string, range: string) => Result;
  convertTableToRange: (workbook: SheetWorkbook, tableName: string) => Result;
  setTableOptions: (
    workbook: SheetWorkbook,
    input: {
      tableName: string;
      styleId?: string;
      headerRow?: boolean;
      totalRow?: boolean;
      options?: Partial<TableInfo['options']>;
    },
  ) => Result;
  setTableTotal: (
    workbook: SheetWorkbook,
    input: { tableName: string; column: string; totalFunction: TableTotalFunction },
  ) => Result;
  setCalculatedColumn: (
    workbook: SheetWorkbook,
    input: { tableName: string; column: string; formula: string },
  ) => Promise<{ workbook: SheetWorkbook; exceptions: string[] }>;
  removeTableDuplicates: (
    workbook: SheetWorkbook,
    tableName: string,
  ) => Promise<{ workbook: SheetWorkbook; removed: number }>;
}

const TOTAL_FUNCTIONS: TableTotalFunction[] = [
  'none',
  'average',
  'count',
  'countNums',
  'max',
  'min',
  'sum',
  'stdDev',
  'var',
];

/**
 * Insert > Tables for the Sheet sidebar (slice 13): create a bound
 * Table from a range, then rename/resize/convert, style options,
 * total-row aggregates, calculated columns, remove duplicates.
 * All processing runs server-side.
 */
export function SheetTablesSection(props: Props) {
  const { t } = useTranslation();
  const [range, setRange] = useState('A1:C4');
  const [hasHeaders, setHasHeaders] = useState(true);
  const [newTableName, setNewTableName] = useState('');
  const [styleId, setStyleId] = useState('medium-2');
  const [selected, setSelected] = useState('');
  const [renameTo, setRenameTo] = useState('');
  const [resizeTo, setResizeTo] = useState('');
  const [column, setColumn] = useState('');
  const [totalFunction, setTotalFunction] = useState<TableTotalFunction>('sum');
  const [formula, setFormula] = useState('=[@Qty]*[@Price]');
  const [refresh, setRefresh] = useState(0);
  const tables = useMemo(() => {
    void refresh;
    const wb = props.peek();
    return wb ? listTables(wb).tables : [];
  }, [props, refresh]);
  const table = tables.find((entry) => entry.name === selected) ?? tables[0];

  const run = (action: (wb: SheetWorkbook) => Result, done?: (wb: SheetWorkbook) => void) => {
    const wb = props.snapshot();
    if (!wb) return;
    fireAndForget(
      'run sheet tables action',
      (async () => {
        try {
          const result = await action(wb);
          props.apply(result.workbook);
          setRefresh((n) => n + 1);
          done?.(result.workbook);
          toast.add({ type: 'success', title: t('sheet.tables.done') });
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };

  const optionToggles: { key: keyof TableInfo['options']; label: string }[] = [
    { key: 'bandedRows', label: 'bandedRows' },
    { key: 'bandedColumns', label: 'bandedColumns' },
    { key: 'firstColumn', label: 'firstColumn' },
    { key: 'lastColumn', label: 'lastColumn' },
    { key: 'filterButtons', label: 'filterButtons' },
  ];

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.tables.title')}</p>
      <Input
        className={inputCls}
        value={range}
        onChange={(e) => setRange(e.target.value)}
        aria-label={t('sheet.tables.range')}
        placeholder={t('sheet.tables.range')}
      />
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={newTableName}
          onChange={(e) => setNewTableName(e.target.value)}
          aria-label={t('sheet.tables.name')}
          placeholder={t('sheet.tables.name')}
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          data-highlight-active={hasHeaders || undefined}
          className={btnCls}
          aria-pressed={hasHeaders}
          onClick={() => setHasHeaders((v) => !v)}
        >
          {t('sheet.tables.hasHeaders')}
        </Button>
      </div>
      <ChoiceSelect
        className={inputCls}
        value={styleId}
        onValueChange={(e) => setStyleId(e)}
        aria-label={t('sheet.tables.style')}
      >
        {BUILTIN_TABLE_STYLES.map((style) => (
          <option key={style.id} value={style.id}>
            {style.name}
          </option>
        ))}
      </ChoiceSelect>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          run((wb) =>
            props.createTable(wb, {
              range,
              hasHeaders,
              name: newTableName || undefined,
              styleId,
            }),
          )
        }
      >
        {t('sheet.tables.create')}
      </Button>
      {table ? (
        <>
          <ChoiceSelect
            className={inputCls}
            value={table.name}
            onValueChange={(e) => setSelected(e)}
            aria-label={t('sheet.tables.select')}
          >
            {tables.map((entry) => (
              <option key={entry.name} value={entry.name}>
                {entry.name} · {entry.sheetName}!{entry.range}
              </option>
            ))}
          </ChoiceSelect>
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              type="button"
              data-highlight-active={table.headerRow || undefined}
              className={btnCls}
              aria-pressed={table.headerRow}
              onClick={() =>
                run((wb) =>
                  props.setTableOptions(wb, {
                    tableName: table.name,
                    headerRow: !table.headerRow,
                  }),
                )
              }
            >
              {t('sheet.tables.headerRow')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              type="button"
              data-highlight-active={table.totalRow || undefined}
              className={btnCls}
              aria-pressed={table.totalRow}
              onClick={() =>
                run((wb) =>
                  props.setTableOptions(wb, { tableName: table.name, totalRow: !table.totalRow }),
                )
              }
            >
              {t('sheet.tables.totalRow')}
            </Button>
            {optionToggles.map(({ key, label }) => (
              <Button
                variant="secondary"
                size="sm"
                key={key}
                type="button"
                data-highlight-active={table.options[key] || undefined}
                className={btnCls}
                aria-pressed={table.options[key]}
                onClick={() =>
                  run((wb) =>
                    props.setTableOptions(wb, {
                      tableName: table.name,
                      options: { [key]: !table.options[key] },
                    }),
                  )
                }
              >
                {t(`sheet.tables.${label}`)}
              </Button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <Input
              className={inputCls}
              value={renameTo}
              onChange={(e) => setRenameTo(e.target.value)}
              aria-label={t('sheet.tables.renameTo')}
              placeholder={t('sheet.tables.renameTo')}
            />
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() => run((wb) => props.renameTable(wb, table.name, renameTo))}
            >
              {t('sheet.tables.rename')}
            </Button>
          </div>
          <div className="flex gap-1.5">
            <Input
              className={inputCls}
              value={resizeTo}
              onChange={(e) => setResizeTo(e.target.value)}
              aria-label={t('sheet.tables.resizeTo')}
              placeholder={table.range}
            />
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() => run((wb) => props.resizeTable(wb, table.name, resizeTo))}
            >
              {t('sheet.tables.resize')}
            </Button>
          </div>
          <ChoiceSelect
            className={inputCls}
            value={column || table.columns[0]?.name || ''}
            onValueChange={(e) => setColumn(e)}
            aria-label={t('sheet.tables.column')}
          >
            {table.columns.map((entry) => (
              <option key={entry.name} value={entry.name}>
                {entry.name}
              </option>
            ))}
          </ChoiceSelect>
          <div className="flex gap-1.5">
            <ChoiceSelect
              className={inputCls}
              value={totalFunction}
              onValueChange={(e) => setTotalFunction(e as TableTotalFunction)}
              aria-label={t('sheet.tables.totalFunction')}
            >
              {TOTAL_FUNCTIONS.map((fn) => (
                <option key={fn} value={fn}>
                  {t(`sheet.tables.total.${fn}`)}
                </option>
              ))}
            </ChoiceSelect>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() =>
                run((wb) =>
                  props.setTableTotal(wb, {
                    tableName: table.name,
                    column: column || (table.columns[0]?.name as string),
                    totalFunction,
                  }),
                )
              }
            >
              {t('sheet.tables.setTotal')}
            </Button>
          </div>
          <div className="flex gap-1.5">
            <Input
              className={inputCls}
              value={formula}
              onChange={(e) => setFormula(e.target.value)}
              aria-label={t('sheet.tables.calculatedFormula')}
              placeholder={t('sheet.tables.calculatedFormula')}
            />
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() =>
                run(async (wb) => {
                  const result = await props.setCalculatedColumn(wb, {
                    tableName: table.name,
                    column: column || (table.columns[0]?.name as string),
                    formula,
                  });
                  if (result.exceptions.length) {
                    toast.add({
                      type: 'success',
                      title: t('sheet.tables.exceptions', {
                        count: result.exceptions.length,
                        refs: result.exceptions.join(', '),
                      }),
                    });
                  }
                  return result;
                })
              }
            >
              {t('sheet.tables.setCalculated')}
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() =>
                run(async (wb) => {
                  const result = await props.removeTableDuplicates(wb, table.name);
                  toast.add({
                    type: 'success',
                    title: t('sheet.tables.duplicatesRemoved', { count: result.removed }),
                  });
                  return result;
                })
              }
            >
              {t('sheet.tables.removeDuplicates')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() => run((wb) => props.convertTableToRange(wb, table.name))}
            >
              {t('sheet.tables.convert')}
            </Button>
          </div>
        </>
      ) : (
        <p className="px-1 text-xs text-muted-foreground">{t('sheet.tables.empty')}</p>
      )}
    </div>
  );
}
