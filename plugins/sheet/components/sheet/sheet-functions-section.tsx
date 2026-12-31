import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { parseA1Range } from '@dockflow/lib/parse-a1-range';
import {
  SHEET_FUNCTION_CATEGORIES,
  searchSheetFunctions,
} from '@dockflow/plugin-sheet/functions/sheet-function-catalogue';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
}

/**
 * Insert Function for the Sheet sidebar (slice 5): search + category
 * browse over the shared catalogue, signature/description readout, and
 * insert `=NAME()` into a chosen cell. Calculation stays server-side.
 */
export function SheetFunctionsSection({ snapshot, apply }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [cellRef, setCellRef] = useState('A1');
  const [selected, setSelected] = useState<string | null>(null);
  const results = useMemo(
    () => searchSheetFunctions(query, category || undefined).slice(0, 40),
    [query, category],
  );
  const info = results.find((f) => f.name === selected) ?? results[0];

  const insert = () => {
    if (!info) return;
    const workbook = snapshot();
    if (!workbook) return;
    const range = parseA1Range(cellRef);
    const sheetId = workbook.sheetOrder[0];
    const sheet = sheetId ? workbook.sheets[sheetId] : undefined;
    if (!range || !sheet) {
      toast.add({ type: 'error', title: t('sheet.functions.invalidCell') });
      return;
    }
    const row = String(range.startRow);
    const col = String(range.startColumn);
    sheet.cellData[row] = {
      ...sheet.cellData[row],
      [col]: { ...sheet.cellData[row]?.[col], f: `=${info.name}()` },
    };
    apply(workbook);
    toast.add({ type: 'success', title: t('sheet.functions.inserted', { name: info.name }) });
  };

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.functions.title')}</p>
      <Input
        className={inputCls}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('sheet.functions.search')}
        aria-label={t('sheet.functions.search')}
      />
      <ChoiceSelect
        className={inputCls}
        value={category}
        onValueChange={(e) => setCategory(e)}
        aria-label={t('sheet.functions.category')}
      >
        <option value="">{t('sheet.functions.allCategories')}</option>
        {SHEET_FUNCTION_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </ChoiceSelect>
      <div className="max-h-48 overflow-y-auto">
        {results.map((f) => (
          <Button
            variant="secondary"
            size="sm"
            key={f.name}
            type="button"
            aria-pressed={info?.name === f.name}
            data-highlight-active={info?.name === f.name || undefined}
            className="block w-full rounded-md px-2 py-1 text-start text-xs hover:bg-accent"
            onClick={() => setSelected(f.name)}
          >
            <span className="font-medium">{f.name}</span>{' '}
            <span className="text-muted-foreground">{f.category}</span>
          </Button>
        ))}
        {results.length === 0 && (
          <p className="px-2 py-1 text-xs text-muted-foreground">
            {t('sheet.functions.noResults')}
          </p>
        )}
      </div>
      {info && (
        <div className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs">
          <p className="font-mono">{info.signature}</p>
          <p className="text-muted-foreground">{info.description}</p>
        </div>
      )}
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={cellRef}
          onChange={(e) => setCellRef(e.target.value)}
          aria-label={t('sheet.functions.cell')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="shrink-0 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs hover:bg-accent"
          onClick={insert}
        >
          {t('sheet.functions.insert')}
        </Button>
      </div>
    </div>
  );
}
