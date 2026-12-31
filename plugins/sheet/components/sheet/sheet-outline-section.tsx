import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { outlineInfo } from '@dockflow/lib/outline-info';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { OutlineAxis, SubtotalFunction } from '@dockflow/plugin-sheet/functions/sheet-outline';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

type Result = Promise<{ workbook: SheetWorkbook }>;

interface Props {
  snapshot: () => SheetWorkbook | null;
  peek: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  group: (workbook: SheetWorkbook, range: string, axis: OutlineAxis) => Result;
  ungroup: (workbook: SheetWorkbook, range: string, axis: OutlineAxis) => Result;
  setCollapsed: (
    workbook: SheetWorkbook,
    axis: OutlineAxis,
    summaryIndex: number,
    collapsed: boolean,
  ) => Result;
  showLevel: (workbook: SheetWorkbook, axis: OutlineAxis, level: number) => Result;
  setSettings: (
    workbook: SheetWorkbook,
    settings: { summaryBelow?: boolean; summaryRight?: boolean; showSymbols?: boolean },
  ) => Result;
  autoOutline: (workbook: SheetWorkbook) => Result;
  clearOutline: (workbook: SheetWorkbook) => Result;
  applySubtotals: (
    workbook: SheetWorkbook,
    input: {
      range: string;
      groupByColumn: string;
      columns: string[];
      fn: SubtotalFunction;
      pageBreakBetween: boolean;
    },
  ) => Result;
  removeSubtotals: (workbook: SheetWorkbook) => Result;
}

const FUNCTIONS: SubtotalFunction[] = [
  'sum',
  'count',
  'average',
  'max',
  'min',
  'product',
  'countNums',
  'stdDev',
  'var',
];

/**
 * Data > Outline & Subtotal for the Sheet sidebar (slice 14):
 * group/ungroup rows and columns, collapse/expand, level buttons,
 * outline settings, auto outline, subtotal dialog fields.
 * All processing runs server-side.
 */
export function SheetOutlineSection(props: Props) {
  const { t } = useTranslation();
  const [range, setRange] = useState('A2:A6');
  const [axis, setAxis] = useState<OutlineAxis>('rows');
  const [subtotalRange, setSubtotalRange] = useState('A1:B6');
  const [groupBy, setGroupBy] = useState('A');
  const [columns, setColumns] = useState('B');
  const [fn, setFn] = useState<SubtotalFunction>('sum');
  const [pageBreak, setPageBreak] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const info = useMemo(() => {
    void refresh;
    const wb = props.peek();
    return wb ? outlineInfo(wb) : null;
  }, [props, refresh]);
  const groups = axis === 'rows' ? (info?.rowGroups ?? []) : (info?.columnGroups ?? []);
  const maxLevel = axis === 'rows' ? (info?.maxRowLevel ?? 0) : (info?.maxColumnLevel ?? 0);

  const run = (action: (wb: SheetWorkbook) => Result) => {
    const wb = props.snapshot();
    if (!wb) return;
    fireAndForget(
      'run sheet outline action',
      (async () => {
        try {
          const result = await action(wb);
          props.apply(result.workbook);
          setRefresh((n) => n + 1);
          toast.add({ type: 'success', title: t('sheet.outline.done') });
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.outline.title')}</p>
      <div className="flex gap-1">
        {(['rows', 'columns'] as const).map((value) => (
          <Button
            variant="outline"
            size="sm"
            key={value}
            type="button"
            className={btnCls}
            aria-pressed={axis === value}
            onClick={() => setAxis(value)}
          >
            {t(value === 'rows' ? 'sheet.outline.axisRows' : 'sheet.outline.axisColumns')}
          </Button>
        ))}
      </div>
      <Input
        className={inputCls}
        value={range}
        onChange={(e) => setRange(e.target.value)}
        aria-label={t('sheet.outline.range')}
        placeholder={t('sheet.outline.range')}
      />
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.group(wb, range, axis))}
        >
          {t('sheet.outline.group')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.ungroup(wb, range, axis))}
        >
          {t('sheet.outline.ungroup')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.autoOutline(wb))}
        >
          {t('sheet.outline.autoOutline')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.clearOutline(wb))}
        >
          {t('sheet.outline.clear')}
        </Button>
      </div>
      {groups.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">{t('sheet.outline.empty')}</p>
      ) : (
        <>
          <p className="px-1 text-xs text-muted-foreground">
            {t('sheet.outline.groups', { count: groups.length, level: maxLevel })}
          </p>
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-xs text-muted-foreground">{t('sheet.outline.level')}</span>
            {Array.from({ length: maxLevel + 1 }, (_, i) => i + 1).map((level) => (
              <Button
                variant="outline"
                size="sm"
                key={level}
                type="button"
                className={btnCls}
                onClick={() => run((wb) => props.showLevel(wb, axis, level))}
              >
                {level}
              </Button>
            ))}
          </div>
          {groups.map((group) => (
            <div
              key={`${group.axis}-${group.summaryIndex}-${group.detailStart}`}
              className="flex items-center justify-between gap-1 px-1 text-xs"
            >
              <span>
                {group.detailStart + 1}–{group.detailEnd + 1} · L{group.level}
              </span>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className={btnCls}
                onClick={() =>
                  run((wb) => props.setCollapsed(wb, axis, group.summaryIndex, !group.collapsed))
                }
              >
                {t(group.collapsed ? 'sheet.outline.expand' : 'sheet.outline.collapse')}
              </Button>
            </div>
          ))}
        </>
      )}
      {info ? (
        <div className="flex flex-col gap-1 px-1 text-xs">
          {(
            [
              ['summaryBelow', info.settings.summaryBelow],
              ['summaryRight', info.settings.summaryRight],
              ['showSymbols', info.settings.showSymbols],
            ] as const
          ).map(([key, value]) => (
            <label key={key} className="flex items-center gap-2">
              <Checkbox
                checked={value}
                onCheckedChange={(e) => run((wb) => props.setSettings(wb, { [key]: e }))}
              />
              {t(`sheet.outline.${key}`)}
            </label>
          ))}
        </div>
      ) : null}
      <Input
        className={inputCls}
        value={subtotalRange}
        onChange={(e) => setSubtotalRange(e.target.value)}
        aria-label={t('sheet.outline.subtotalRange')}
        placeholder={t('sheet.outline.subtotalRange')}
      />
      <Input
        className={inputCls}
        value={groupBy}
        onChange={(e) => setGroupBy(e.target.value)}
        aria-label={t('sheet.outline.groupBy')}
        placeholder={t('sheet.outline.groupBy')}
      />
      <Input
        className={inputCls}
        value={columns}
        onChange={(e) => setColumns(e.target.value)}
        aria-label={t('sheet.outline.columns')}
        placeholder={t('sheet.outline.columns')}
      />
      <ChoiceSelect
        className={inputCls}
        value={fn}
        onValueChange={(e) => setFn(e as SubtotalFunction)}
        aria-label={t('sheet.outline.fn')}
      >
        {FUNCTIONS.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </ChoiceSelect>
      <label className="flex items-center gap-2 px-1 text-xs">
        <Checkbox checked={pageBreak} onCheckedChange={(e) => setPageBreak(e)} />
        {t('sheet.outline.pageBreak')}
      </label>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) =>
              props.applySubtotals(wb, {
                range: subtotalRange,
                groupByColumn: groupBy,
                columns: columns
                  .split(',')
                  .map((c) => c.trim())
                  .filter(Boolean),
                fn,
                pageBreakBetween: pageBreak,
              }),
            )
          }
        >
          {t('sheet.outline.applySubtotals')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run((wb) => props.removeSubtotals(wb))}
        >
          {t('sheet.outline.removeSubtotals')}
        </Button>
      </div>
    </div>
  );
}
