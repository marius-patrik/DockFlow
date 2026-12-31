import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  SheetAutoSumFunction,
  SheetClipboardPayload,
  SheetFillDirection,
  SheetPasteMode,
  SheetPasteOperation,
  SheetSeriesType,
} from '../../functions/sheet-clipboard';
import type { SheetWorkbook } from '../../functions/sheet-model';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  copy: (workbook: SheetWorkbook, range: string) => Promise<{ payload: SheetClipboardPayload }>;
  paste: (
    workbook: SheetWorkbook,
    options: {
      payload: SheetClipboardPayload;
      destination: string;
      mode: SheetPasteMode;
      operation: SheetPasteOperation;
      skipBlanks: boolean;
      transpose: boolean;
    },
  ) => Promise<{ workbook: SheetWorkbook; pasted: number }>;
  cut: (
    workbook: SheetWorkbook,
    options: { range: string; destination: string },
  ) => Promise<{ workbook: SheetWorkbook; moved: number }>;
  fill: (
    workbook: SheetWorkbook,
    options: { range: string; direction: SheetFillDirection },
  ) => Promise<{ workbook: SheetWorkbook; filled: number }>;
  series: (
    workbook: SheetWorkbook,
    options: { range: string; type: SheetSeriesType; step: number },
  ) => Promise<{ workbook: SheetWorkbook; filled: number }>;
  autoSum: (
    workbook: SheetWorkbook,
    options: { target: string; fn: SheetAutoSumFunction },
  ) => Promise<{ workbook: SheetWorkbook; formula: string }>;
}

/**
 * Clipboard & fill for the Sheet sidebar (slice 9). Operations run
 * server-side; this holds the copy payload and applies returned
 * workbooks.
 */
export function SheetClipboardSection({
  snapshot,
  apply,
  copy,
  paste,
  cut,
  fill,
  series,
  autoSum,
}: Props) {
  const { t } = useTranslation();
  const [range, setRange] = useState('A1:B2');
  const [destination, setDestination] = useState('D1');
  const [mode, setMode] = useState<SheetPasteMode>('all');
  const [operation, setOperation] = useState<SheetPasteOperation>('none');
  const [skipBlanks, setSkipBlanks] = useState(false);
  const [transpose, setTranspose] = useState(false);
  const [payload, setPayload] = useState<SheetClipboardPayload | null>(null);
  const [seriesType, setSeriesType] = useState<SheetSeriesType>('linear');
  const [step, setStep] = useState('1');
  const [sumFn, setSumFn] = useState<SheetAutoSumFunction>('SUM');

  const run = async (fn: (workbook: SheetWorkbook) => Promise<void>) => {
    const workbook = snapshot();
    if (!workbook) return;
    try {
      await fn(workbook);
    } catch (error) {
      toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
    }
  };

  const doPaste = (pasteMode: SheetPasteMode) =>
    void run(async (workbook) => {
      if (!payload) {
        toast.add({ type: 'error', title: t('sheet.clipboard.copyFirst') });
        return;
      }
      const r = await paste(workbook, {
        payload,
        destination,
        mode: pasteMode,
        operation,
        skipBlanks,
        transpose,
      });
      apply(r.workbook);
      toast.add({ type: 'success', title: t('sheet.clipboard.pasted', { count: r.pasted }) });
    });

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.clipboard.title')}</p>
      <Input
        className={inputCls}
        value={range}
        onChange={(e) => setRange(e.target.value)}
        aria-label={t('sheet.clipboard.source')}
        placeholder={t('sheet.clipboard.source')}
      />
      <Input
        className={inputCls}
        value={destination}
        onChange={(e) => setDestination(e.target.value)}
        aria-label={t('sheet.clipboard.destination')}
        placeholder={t('sheet.clipboard.destination')}
      />
      <div className="flex gap-1.5">
        <ChoiceSelect
          className={inputCls}
          value={mode}
          onValueChange={(e) => setMode(e as SheetPasteMode)}
          aria-label={t('sheet.clipboard.mode')}
        >
          <option value="all">{t('sheet.clipboard.modeAll')}</option>
          <option value="formulas">{t('sheet.clipboard.modeFormulas')}</option>
          <option value="values">{t('sheet.clipboard.modeValues')}</option>
          <option value="formats">{t('sheet.clipboard.modeFormats')}</option>
          <option value="valuesAndNumberFormats">{t('sheet.clipboard.modeValuesNumFmt')}</option>
          <option value="allExceptBorders">{t('sheet.clipboard.modeExceptBorders')}</option>
          <option value="link">{t('sheet.clipboard.modeLink')}</option>
        </ChoiceSelect>
        <ChoiceSelect
          className={inputCls}
          value={operation}
          onValueChange={(e) => setOperation(e as SheetPasteOperation)}
          aria-label={t('sheet.clipboard.operation')}
        >
          <option value="none">{t('sheet.clipboard.opNone')}</option>
          <option value="add">{t('sheet.clipboard.opAdd')}</option>
          <option value="subtract">{t('sheet.clipboard.opSubtract')}</option>
          <option value="multiply">{t('sheet.clipboard.opMultiply')}</option>
          <option value="divide">{t('sheet.clipboard.opDivide')}</option>
        </ChoiceSelect>
      </div>
      <label className="flex items-center gap-1.5 text-xs">
        <Checkbox checked={skipBlanks} onCheckedChange={(e) => setSkipBlanks(e)} />
        {t('sheet.clipboard.skipBlanks')}
      </label>
      <label className="flex items-center gap-1.5 text-xs">
        <Checkbox checked={transpose} onCheckedChange={(e) => setTranspose(e)} />
        {t('sheet.clipboard.transpose')}
      </label>
      <div className="flex flex-wrap gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            void run(async (workbook) => {
              const r = await copy(workbook, range);
              setPayload(r.payload);
              toast.add({
                type: 'success',
                title: t('sheet.clipboard.copied', { count: r.payload.cells.length }),
              });
            })
          }
        >
          {t('sheet.clipboard.copy')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => doPaste(mode)}
        >
          {t('sheet.clipboard.paste')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            void run(async (workbook) => {
              const r = await cut(workbook, { range, destination });
              apply(r.workbook);
              toast.add({
                type: 'success',
                title: t('sheet.clipboard.moved', { count: r.moved }),
              });
            })
          }
        >
          {t('sheet.clipboard.cut')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => doPaste('formats')}
        >
          {t('sheet.clipboard.formatPainter')}
        </Button>
      </div>
      <p className={headCls}>{t('sheet.clipboard.fillTitle')}</p>
      <div className="flex flex-wrap gap-1.5">
        {(['down', 'right', 'up', 'left'] as const).map((direction) => (
          <Button
            variant="outline"
            size="sm"
            key={direction}
            type="button"
            className={btnCls}
            onClick={() =>
              void run(async (workbook) => {
                const r = await fill(workbook, { range, direction });
                apply(r.workbook);
                toast.add({
                  type: 'success',
                  title: t('sheet.clipboard.filled', { count: r.filled }),
                });
              })
            }
          >
            {t(`sheet.clipboard.fill${direction[0]?.toUpperCase()}${direction.slice(1)}`)}
          </Button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <ChoiceSelect
          className={inputCls}
          value={seriesType}
          onValueChange={(e) => setSeriesType(e as SheetSeriesType)}
          aria-label={t('sheet.clipboard.seriesType')}
        >
          <option value="linear">{t('sheet.clipboard.seriesLinear')}</option>
          <option value="growth">{t('sheet.clipboard.seriesGrowth')}</option>
          <option value="date">{t('sheet.clipboard.seriesDate')}</option>
        </ChoiceSelect>
        <Input
          className={inputCls}
          value={step}
          onChange={(e) => setStep(e.target.value)}
          aria-label={t('sheet.clipboard.step')}
          placeholder={t('sheet.clipboard.step')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            void run(async (workbook) => {
              const r = await series(workbook, {
                range,
                type: seriesType,
                step: Number(step) || 1,
              });
              apply(r.workbook);
              toast.add({
                type: 'success',
                title: t('sheet.clipboard.filled', { count: r.filled }),
              });
            })
          }
        >
          {t('sheet.clipboard.series')}
        </Button>
      </div>
      <div className="flex gap-1.5">
        <ChoiceSelect
          className={inputCls}
          value={sumFn}
          onValueChange={(e) => setSumFn(e as SheetAutoSumFunction)}
          aria-label={t('sheet.clipboard.autoSum')}
        >
          <option value="SUM">SUM</option>
          <option value="AVERAGE">AVERAGE</option>
          <option value="COUNT">COUNT</option>
          <option value="MAX">MAX</option>
          <option value="MIN">MIN</option>
        </ChoiceSelect>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            void run(async (workbook) => {
              const r = await autoSum(workbook, { target: destination, fn: sumFn });
              apply(r.workbook);
              toast.add({ type: 'success', title: r.formula });
            })
          }
        >
          {t('sheet.clipboard.autoSum')}
        </Button>
      </div>
    </div>
  );
}
