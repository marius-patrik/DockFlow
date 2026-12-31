import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { btnCls, headCls, inputCls } from './part-01';
import type { MergeControlsProps } from './part-02';

/** Merge cell styles from a saved workbook or pasted workbook JSON. */
export function MergeControls({
  onConflict,
  setOnConflict,
  savedWorkbooks,
  loadSaved,
  mergeFrom,
  mergeResult,
}: MergeControlsProps) {
  const { t } = useTranslation();
  const [mergeJson, setMergeJson] = useState('');
  const [mergeSourceId, setMergeSourceId] = useState('');
  return (
    <>
      <p className={headCls}>
        {t('sheet.styles.mergeTitle', { defaultValue: 'Merge styles from workbook' })}
      </p>
      <ChoiceSelect
        className={inputCls}
        value={onConflict}
        onValueChange={(e) => setOnConflict(e as 'skip' | 'overwrite' | 'rename')}
        aria-label={t('sheet.styles.onConflict', { defaultValue: 'On name conflict' })}
      >
        <option value="skip">{t('sheet.styles.conflictSkip', { defaultValue: 'Skip' })}</option>
        <option value="overwrite">
          {t('sheet.styles.conflictOverwrite', { defaultValue: 'Overwrite' })}
        </option>
        <option value="rename">
          {t('sheet.styles.conflictRename', { defaultValue: 'Rename' })}
        </option>
      </ChoiceSelect>
      {savedWorkbooks && loadSaved ? (
        <div className="flex gap-1.5">
          <ChoiceSelect
            className={inputCls}
            value={mergeSourceId}
            onValueChange={(e) => setMergeSourceId(e)}
            aria-label={t('sheet.styles.mergeSource', { defaultValue: 'Source workbook' })}
          >
            <option value="">
              {t('sheet.styles.mergeSource', { defaultValue: 'Source workbook' })}
            </option>
            {savedWorkbooks.map((saved) => (
              <option key={saved.id} value={saved.id}>
                {saved.name}
              </option>
            ))}
          </ChoiceSelect>
          <Button
            variant="ghost"
            size="default"
            type="button"
            className={btnCls}
            onClick={() => {
              if (!mergeSourceId) return;
              void loadSaved(Number(mergeSourceId))
                .then((sourceWorkbook) => mergeFrom(sourceWorkbook))
                .catch((error: unknown) =>
                  toast.add({
                    type: 'error',
                    title: error instanceof Error ? error.message : 'Failed',
                  }),
                );
            }}
          >
            {t('sheet.styles.merge', { defaultValue: 'Merge' })}
          </Button>
        </div>
      ) : null}
      <Textarea
        className={inputCls}
        value={mergeJson}
        onChange={(e) => setMergeJson(e.target.value)}
        aria-label={t('sheet.styles.mergeJson')}
        placeholder={t('sheet.styles.mergeJson')}
        rows={2}
      />
      <Button
        variant="ghost"
        size="default"
        type="button"
        className={btnCls}
        onClick={() => {
          try {
            mergeFrom(JSON.parse(mergeJson) as SheetWorkbook);
          } catch (error) {
            toast.add({
              type: 'error',
              title: error instanceof Error ? error.message : 'Failed',
            });
          }
        }}
      >
        {t('sheet.styles.mergeStyles')}
      </Button>
      {mergeResult ? <p className="px-1 text-xs">{mergeResult}</p> : null}
    </>
  );
}
