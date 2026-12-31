import { columnFromInput } from '@dockflow/lib/column-from-input';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { createCustomList } from '@dockflow/lib/create-custom-list';
import { deleteCustomList } from '@dockflow/lib/delete-custom-list';
import { listCustomLists } from '@dockflow/lib/list-custom-lists';
import { parseA1Range } from '@dockflow/lib/parse-a1-range';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  sort: (
    workbook: SheetWorkbook,
    options: {
      range: string;
      index: number;
      order: 'asc' | 'desc';
      hasHeaders: boolean;
      customList?: string | undefined;
    },
  ) => Promise<{ workbook: SheetWorkbook; sorted: number }>;
  autoFilter: (workbook: SheetWorkbook, range: string) => Promise<{ workbook: SheetWorkbook }>;
  applyFilter: (
    workbook: SheetWorkbook,
    column: number,
    value: string,
  ) => Promise<{ workbook: SheetWorkbook; visible: number; hidden: number }>;
  clearFilter: (workbook: SheetWorkbook) => Promise<{ workbook: SheetWorkbook }>;
  removeDuplicates: (
    workbook: SheetWorkbook,
    options: { range: string; hasHeaders: boolean },
  ) => Promise<{ workbook: SheetWorkbook; removed: number }>;
  textToColumns: (
    workbook: SheetWorkbook,
    options: { range: string; delimiter: string },
  ) => Promise<{ workbook: SheetWorkbook; columns: number }>;
}

/**
 * Sort & Filter / Data Tools for the Sheet sidebar (slice 8). All
 * operations run server-side; this renders options and applies the
 * returned workbook.
 */
export function SheetDataSection({
  snapshot,
  apply,
  sort,
  autoFilter,
  applyFilter,
  clearFilter,
  removeDuplicates,
  textToColumns,
}: Props) {
  const { t } = useTranslation();
  const [range, setRange] = useState('A1:C10');
  const [column, setColumn] = useState('A');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [hasHeaders, setHasHeaders] = useState(true);
  const [filterValue, setFilterValue] = useState('');
  const [delimiter, setDelimiter] = useState(',');
  const [customList, setCustomList] = useState('');
  const [newListName, setNewListName] = useState('');
  const [newListEntries, setNewListEntries] = useState('');
  const workbookNow = snapshot();
  const customLists = workbookNow ? listCustomLists(workbookNow) : [];

  const run = async (fn: (workbook: SheetWorkbook) => Promise<void>) => {
    const workbook = snapshot();
    if (!workbook) return;
    try {
      await fn(workbook);
    } catch (error) {
      toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
    }
  };

  const levelIndex = () => {
    const parsed = parseA1Range(range);
    return Math.max(0, columnFromInput(column) - (parsed?.startColumn ?? 0));
  };

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.data.title')}</p>
      <Input
        className={inputCls}
        value={range}
        onChange={(e) => setRange(e.target.value)}
        aria-label={t('sheet.data.range')}
        placeholder={t('sheet.data.range')}
      />
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={column}
          onChange={(e) => setColumn(e.target.value)}
          aria-label={t('sheet.data.column')}
          placeholder={t('sheet.data.column')}
        />
        <ChoiceSelect
          className={inputCls}
          value={order}
          onValueChange={(e) => setOrder(e as 'asc' | 'desc')}
          aria-label={t('sheet.data.order')}
        >
          <option value="asc">{t('sheet.data.asc')}</option>
          <option value="desc">{t('sheet.data.desc')}</option>
        </ChoiceSelect>
      </div>
      <label className="flex items-center gap-1.5 text-xs">
        <Checkbox checked={hasHeaders} onCheckedChange={(e) => setHasHeaders(e)} />
        {t('sheet.data.hasHeaders')}
      </label>
      <div className="flex gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            void run(async (workbook) => {
              const r = await sort(workbook, {
                range,
                index: levelIndex(),
                order,
                hasHeaders,
                customList: customList || undefined,
              });
              apply(r.workbook);
              toast.add({ type: 'success', title: t('sheet.data.sorted', { count: r.sorted }) });
            })
          }
        >
          {t('sheet.data.sort')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            void run(async (workbook) => {
              const r = await removeDuplicates(workbook, { range, hasHeaders });
              apply(r.workbook);
              toast.add({
                type: 'success',
                title: t('sheet.data.duplicatesRemoved', { count: r.removed }),
              });
            })
          }
        >
          {t('sheet.data.removeDuplicates')}
        </Button>
      </div>
      <ChoiceSelect
        className={inputCls}
        value={customList}
        onValueChange={(e) => setCustomList(e)}
        aria-label={t('sheet.data.customLists')}
      >
        <option value="">{t('sheet.data.order')}</option>
        <option value="weekdays">weekdays</option>
        <option value="months">months</option>
        {customLists.map((list) => (
          <option key={list.name} value={list.name}>
            {list.name}
          </option>
        ))}
      </ChoiceSelect>
      <p className={headCls}>{t('sheet.data.customLists')}</p>
      {customLists.map((list) => (
        <div key={list.name} className="flex items-center gap-1.5 text-xs">
          <Button
            variant="plain"
            size="none"
            type="button"
            className="min-w-0 flex-1 truncate text-start"
            onClick={() => setCustomList(list.name)}
          >
            {list.name}: {list.entries.join(', ')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            aria-label={`${t('sheet.data.deleteCustomList')}: ${list.name}`}
            onClick={() =>
              void run(async (workbook) => {
                const r = deleteCustomList(workbook, list.name);
                if (!r.deleted) return;
                apply(r.workbook);
                if (customList === list.name) setCustomList('');
                toast.add({ type: 'success', title: t('sheet.data.customListDeleted') });
              })
            }
          >
            {'\u00d7'}
          </Button>
        </div>
      ))}
      <Input
        className={inputCls}
        value={newListName}
        onChange={(e) => setNewListName(e.target.value)}
        aria-label={t('sheet.data.customListName')}
        placeholder={t('sheet.data.customListName')}
      />
      <Input
        className={inputCls}
        value={newListEntries}
        onChange={(e) => setNewListEntries(e.target.value)}
        aria-label={t('sheet.data.customListEntries')}
        placeholder={t('sheet.data.customListEntries')}
      />
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          void run(async (workbook) => {
            const r = createCustomList(workbook, newListName, newListEntries);
            apply(r.workbook);
            setCustomList(r.list.name);
            setNewListName('');
            setNewListEntries('');
            toast.add({ type: 'success', title: t('sheet.data.customListCreated') });
          })
        }
      >
        {t('sheet.data.createCustomList')}
      </Button>
      <p className={headCls}>{t('sheet.data.filter')}</p>
      <Input
        className={inputCls}
        value={filterValue}
        onChange={(e) => setFilterValue(e.target.value)}
        aria-label={t('sheet.data.contains')}
        placeholder={t('sheet.data.contains')}
      />
      <div className="flex gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            void run(async (workbook) => {
              const set = await autoFilter(workbook, range);
              const r = await applyFilter(set.workbook, columnFromInput(column), filterValue);
              apply(r.workbook);
              toast.add({
                type: 'success',
                title: t('sheet.data.filtered', { visible: r.visible, hidden: r.hidden }),
              });
            })
          }
        >
          {t('sheet.data.applyFilter')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            void run(async (workbook) => {
              const r = await clearFilter(workbook);
              apply(r.workbook);
            })
          }
        >
          {t('sheet.data.clearFilter')}
        </Button>
      </div>
      <p className={headCls}>{t('sheet.data.textToColumns')}</p>
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={delimiter}
          onChange={(e) => setDelimiter(e.target.value)}
          aria-label={t('sheet.data.delimiter')}
          placeholder={t('sheet.data.delimiter')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={`${btnCls} shrink-0`}
          onClick={() =>
            void run(async (workbook) => {
              const r = await textToColumns(workbook, { range, delimiter });
              apply(r.workbook);
              toast.add({
                type: 'success',
                title: t('sheet.data.split', { count: r.columns }),
              });
            })
          }
        >
          {t('sheet.data.splitAction')}
        </Button>
      </div>
    </div>
  );
}
