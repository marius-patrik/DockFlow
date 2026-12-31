import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SheetWorkbook } from '../../functions/sheet-model';
import type { SheetClearMode } from '../../functions/sheet-structure';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

export type SheetStructureOp =
  | 'insertCells'
  | 'deleteCells'
  | 'insertRows'
  | 'deleteRows'
  | 'insertColumns'
  | 'deleteColumns'
  | 'clearRange'
  | 'rowHeight'
  | 'columnWidth'
  | 'setHidden'
  | 'insertSheet'
  | 'deleteSheet'
  | 'renameSheet'
  | 'moveSheet'
  | 'copySheet'
  | 'sheetTabColor'
  | 'sheetHidden';

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  structure: (
    workbook: SheetWorkbook,
    op: SheetStructureOp,
    options: Record<string, unknown>,
  ) => Promise<{ workbook: SheetWorkbook }>;
}

/**
 * Cells & sheets structural operations for the Sheet sidebar (slice 10).
 * Operations run server-side; this renders controls and applies the
 * returned workbook.
 */
export function SheetStructureSection({ snapshot, apply, structure }: Props) {
  const { t } = useTranslation();
  const [range, setRange] = useState('A1:B2');
  const [clearMode, setClearMode] = useState<SheetClearMode>('all');
  const [height, setHeight] = useState('');
  const [width, setWidth] = useState('');
  const [sheetName, setSheetName] = useState('');
  const [newName, setNewName] = useState('');
  const [tabColor, setTabColor] = useState('#ff0000');
  const [visibility, setVisibility] = useState<'visible' | 'hidden' | 'veryHidden'>('visible');

  const run = (op: SheetStructureOp, options: Record<string, unknown>) => {
    const workbook = snapshot();
    if (!workbook) return;
    fireAndForget(
      'run sheet structure action',
      (async () => {
        try {
          const firstSheet = workbook.sheets[workbook.sheetOrder[0] as string]?.name ?? 'Sheet1';
          const result = await structure(workbook, op, {
            sheetName: sheetName || firstSheet,
            ...options,
          });
          apply(result.workbook);
          toast.add({ type: 'success', title: t('sheet.structure.done') });
        } catch (error) {
          toast.add({
            type: 'error',
            title: error instanceof Error ? error.message : 'Failed',
          });
        }
      })(),
    );
  };

  const rangeButtons: { op: SheetStructureOp; options: Record<string, unknown>; label: string }[] =
    [
      { op: 'insertCells', options: { range, shift: 'right' }, label: 'insertCellsRight' },
      { op: 'insertCells', options: { range, shift: 'down' }, label: 'insertCellsDown' },
      { op: 'deleteCells', options: { range, shift: 'left' }, label: 'deleteCellsLeft' },
      { op: 'deleteCells', options: { range, shift: 'up' }, label: 'deleteCellsUp' },
      { op: 'insertRows', options: { range }, label: 'insertRows' },
      { op: 'deleteRows', options: { range }, label: 'deleteRows' },
      { op: 'insertColumns', options: { range }, label: 'insertColumns' },
      { op: 'deleteColumns', options: { range }, label: 'deleteColumns' },
      { op: 'setHidden', options: { range, axis: 'rows', hidden: true }, label: 'hideRows' },
      { op: 'setHidden', options: { range, axis: 'rows', hidden: false }, label: 'showRows' },
      {
        op: 'setHidden',
        options: { range, axis: 'columns', hidden: true },
        label: 'hideColumns',
      },
      {
        op: 'setHidden',
        options: { range, axis: 'columns', hidden: false },
        label: 'showColumns',
      },
    ];

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.structure.title')}</p>
      <Input
        className={inputCls}
        value={range}
        onChange={(e) => setRange(e.target.value)}
        aria-label={t('sheet.structure.range')}
        placeholder={t('sheet.structure.range')}
      />
      <div className="flex flex-wrap gap-1.5">
        {rangeButtons.map((button) => (
          <Button
            variant="outline"
            size="sm"
            key={button.label}
            type="button"
            className={btnCls}
            onClick={() => run(button.op, button.options)}
          >
            {t(`sheet.structure.${button.label}`)}
          </Button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <ChoiceSelect
          className={inputCls}
          value={clearMode}
          onValueChange={(e) => setClearMode(e as SheetClearMode)}
          aria-label={t('sheet.structure.clear')}
        >
          <option value="all">{t('sheet.structure.clearAll')}</option>
          <option value="formats">{t('sheet.structure.clearFormats')}</option>
          <option value="contents">{t('sheet.structure.clearContents')}</option>
        </ChoiceSelect>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run('clearRange', { range, mode: clearMode })}
        >
          {t('sheet.structure.clear')}
        </Button>
      </div>
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={height}
          onChange={(e) => setHeight(e.target.value)}
          aria-label={t('sheet.structure.rowHeight')}
          placeholder={t('sheet.structure.rowHeight')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run('rowHeight', {
              range,
              ...(height ? { height: Number(height) } : {}),
            })
          }
        >
          {height ? t('sheet.structure.set') : t('sheet.structure.autoFit')}
        </Button>
      </div>
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={width}
          onChange={(e) => setWidth(e.target.value)}
          aria-label={t('sheet.structure.columnWidth')}
          placeholder={t('sheet.structure.columnWidth')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run('columnWidth', {
              range,
              ...(width ? { width: Number(width) } : {}),
            })
          }
        >
          {width ? t('sheet.structure.set') : t('sheet.structure.autoFit')}
        </Button>
      </div>
      <p className={headCls}>{t('sheet.structure.sheetsTitle')}</p>
      <Input
        className={inputCls}
        value={sheetName}
        onChange={(e) => setSheetName(e.target.value)}
        aria-label={t('sheet.structure.sheetName')}
        placeholder={t('sheet.structure.sheetName')}
      />
      <Input
        className={inputCls}
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        aria-label={t('sheet.structure.newName')}
        placeholder={t('sheet.structure.newName')}
      />
      <div className="flex flex-wrap gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run('insertSheet', { name: newName || undefined, position: 'after' })}
        >
          {t('sheet.structure.insertSheet')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run('deleteSheet', {})}
        >
          {t('sheet.structure.deleteSheet')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run('renameSheet', { newName })}
        >
          {t('sheet.structure.renameSheet')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run('copySheet', { newName: newName || undefined })}
        >
          {t('sheet.structure.copySheet')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run('moveSheet', { toIndex: 0 })}
        >
          {t('sheet.structure.moveFirst')}
        </Button>
      </div>
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={tabColor}
          onChange={(e) => setTabColor(e.target.value)}
          aria-label={t('sheet.structure.tabColor')}
          placeholder={t('sheet.structure.tabColor')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run('sheetTabColor', { color: tabColor || undefined })}
        >
          {t('sheet.structure.set')}
        </Button>
      </div>
      <div className="flex gap-1.5">
        <ChoiceSelect
          className={inputCls}
          value={visibility}
          onValueChange={(e) => setVisibility(e as typeof visibility)}
          aria-label={t('sheet.structure.visibility')}
        >
          <option value="visible">{t('sheet.structure.visible')}</option>
          <option value="hidden">{t('sheet.structure.hidden')}</option>
          <option value="veryHidden">{t('sheet.structure.veryHidden')}</option>
        </ChoiceSelect>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => run('sheetHidden', { state: visibility })}
        >
          {t('sheet.structure.set')}
        </Button>
      </div>
    </div>
  );
}
