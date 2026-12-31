import { addConditionalFormat } from '@dockflow/lib/add-conditional-format';
import { addDataValidation } from '@dockflow/lib/add-data-validation';
import { clearConditionalFormats } from '@dockflow/lib/clear-conditional-formats';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { createNamesFromTopRow } from '@dockflow/lib/create-names-from-top-row';
import { formatA1Range } from '@dockflow/lib/format-a1-range';
import { parseA1Range } from '@dockflow/lib/parse-a1-range';
import { removeConditionalFormat } from '@dockflow/lib/remove-conditional-format';
import { removeDataValidation } from '@dockflow/lib/remove-data-validation';
import { removeDefinedName } from '@dockflow/lib/remove-defined-name';
import { upsertDefinedName } from '@dockflow/lib/upsert-defined-name';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';

interface Props {
  /** Current live workbook snapshot, or null when not ready. */
  snapshot: () => SheetWorkbook | null;
  /** Apply an edited workbook (reloads grid, marks dirty). */
  apply: (workbook: SheetWorkbook) => void;
  /** Server evaluation readout (circle invalid data). */
  evaluate: (workbook: SheetWorkbook) => Promise<{ matches: number; invalid: string[] }>;
}

/**
 * Name Manager + Conditional Formatting + Data Validation editors for the
 * Sheet sidebar (slice 4). Edits are pure workbook transforms; evaluation
 * stays on the server via sheet.evaluateRules.
 */
export function SheetRulesSection({ snapshot, apply, evaluate }: Props) {
  const { t } = useTranslation();
  const [workbook, setWorkbook] = useState<SheetWorkbook | null>(null);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'workbook' | 'sheet'>('all');
  const [name, setName] = useState('');
  const [refersTo, setRefersTo] = useState('');
  const [nameScope, setNameScope] = useState('');
  const [comment, setComment] = useState('');
  const [selectionRange, setSelectionRange] = useState('A1:D10');
  const [cfRange, setCfRange] = useState('A1:A10');
  const [cfType, setCfType] = useState('cellIs');
  const [cfOperator, setCfOperator] = useState('greaterThan');
  const [cfValue, setCfValue] = useState('');
  const [cfValue2, setCfValue2] = useState('');
  const [cfStop, setCfStop] = useState(false);
  const [dvRange, setDvRange] = useState('A1:A10');
  const [dvType, setDvType] = useState('whole');
  const [dvOperator, setDvOperator] = useState('between');
  const [dvValue, setDvValue] = useState('');
  const [dvValue2, setDvValue2] = useState('');
  const [dvIgnoreBlank, setDvIgnoreBlank] = useState(true);
  const [dvPrompt, setDvPrompt] = useState('');
  const [dvError, setDvError] = useState('');
  const [dvErrorStyle, setDvErrorStyle] = useState('stop');
  const [invalid, setInvalid] = useState<string[] | null>(null);

  const refresh = () => setWorkbook(snapshot());
  const commit = (next: SheetWorkbook | null, okTitle: string) => {
    if (!next) {
      toast.add({ type: 'error', title: t('sheet.rules.invalid') });
      return;
    }
    apply(next);
    setWorkbook(next);
    toast.add({ type: 'success', title: okTitle });
  };

  if (!workbook) {
    return (
      <div>
        <p className={headCls}>{t('sheet.rules.title')}</p>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={`${btnCls} mt-1`}
          onClick={refresh}
        >
          {t('sheet.rules.open')}
        </Button>
      </div>
    );
  }

  const sheetId = workbook.sheetOrder[0] as string;
  const sheet = workbook.sheets[sheetId];
  const names = workbook.definedNames.filter((n) =>
    scopeFilter === 'all'
      ? true
      : scopeFilter === 'workbook'
        ? !n.scopeSheetId
        : Boolean(n.scopeSheetId),
  );

  return (
    <div className="flex flex-col gap-1">
      <p className={headCls}>{t('sheet.rules.names')}</p>
      <ChoiceSelect
        aria-label={t('sheet.rules.scopeFilter')}
        className={inputCls}
        value={scopeFilter}
        onValueChange={(e) => setScopeFilter(e as typeof scopeFilter)}
      >
        <option value="all">{t('sheet.rules.allScopes')}</option>
        <option value="workbook">{t('sheet.rules.workbookScope')}</option>
        <option value="sheet">{t('sheet.rules.sheetScope')}</option>
      </ChoiceSelect>
      {names.map((n) => (
        <div key={`${n.scopeSheetId ?? ''}:${n.name}`} className="flex items-center gap-1 text-xs">
          <Tip content={n.comment ?? n.refersTo}>
            <span className="min-w-0 flex-1 truncate">
              {n.name} → {n.refersTo}
              {n.scopeSheetId
                ? ` (${workbook.sheets[n.scopeSheetId]?.name ?? n.scopeSheetId})`
                : ''}
            </span>
          </Tip>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() =>
              commit(removeDefinedName(workbook, n.name, n.scopeSheetId), t('sheet.rules.deleted'))
            }
          >
            ×
          </Button>
        </div>
      ))}
      <Input
        aria-label={t('sheet.rules.name')}
        className={inputCls}
        placeholder={t('sheet.rules.name')}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Input
        aria-label={t('sheet.rules.refersTo')}
        className={inputCls}
        placeholder="Sheet1!$A$1:$A$10"
        value={refersTo}
        onChange={(e) => setRefersTo(e.target.value)}
      />
      <ChoiceSelect
        aria-label={t('sheet.rules.scope')}
        className={inputCls}
        value={nameScope}
        onValueChange={(e) => setNameScope(e)}
      >
        <option value="">{t('sheet.rules.workbookScope')}</option>
        {workbook.sheetOrder.map((id) => (
          <option key={id} value={id}>
            {workbook.sheets[id]?.name}
          </option>
        ))}
      </ChoiceSelect>
      <Input
        aria-label={t('sheet.rules.comment')}
        className={inputCls}
        placeholder={t('sheet.rules.comment')}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          commit(
            upsertDefinedName(workbook, {
              name: name.trim(),
              refersTo: refersTo.trim(),
              ...(nameScope ? { scopeSheetId: nameScope } : {}),
              ...(comment.trim() ? { comment: comment.trim() } : {}),
            }),
            t('sheet.rules.defined'),
          )
        }
      >
        {t('sheet.rules.define')}
      </Button>
      <div className="flex gap-1">
        <Input
          aria-label={t('sheet.rules.selectionRange')}
          className={inputCls}
          value={selectionRange}
          onChange={(e) => setSelectionRange(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={`${btnCls} shrink-0`}
          onClick={() => {
            const range = parseA1Range(selectionRange);
            if (!range) return commit(null, '');
            const result = createNamesFromTopRow(workbook, sheetId, range);
            commit(
              result.workbook,
              `${t('sheet.rules.created')}: ${result.created.join(', ') || '—'}`,
            );
          }}
        >
          {t('sheet.rules.fromTopRow')}
        </Button>
      </div>

      <p className={headCls}>{t('sheet.rules.conditional')}</p>
      {(sheet?.conditionalFormats ?? []).map((rule, i) => (
        <div
          key={`cf-${rule.priority}-${formatA1Range(rule.range)}-${rule.type}-${rule.formulae.join(' ')}`}
          className="flex items-center gap-1 text-xs"
        >
          <span className="min-w-0 flex-1 truncate">
            #{rule.priority} {formatA1Range(rule.range)} {rule.type}
            {rule.operator ? ` ${rule.operator}` : ''} {rule.formulae.join(' ')}
            {rule.stopIfTrue ? ' ⛔' : ''}
          </span>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() =>
              commit(removeConditionalFormat(workbook, sheetId, i), t('sheet.rules.deleted'))
            }
          >
            ×
          </Button>
        </div>
      ))}
      <Input
        aria-label={t('sheet.rules.range')}
        className={inputCls}
        value={cfRange}
        onChange={(e) => setCfRange(e.target.value)}
      />
      <ChoiceSelect
        aria-label={t('sheet.rules.type')}
        className={inputCls}
        value={cfType}
        onValueChange={(e) => setCfType(e)}
      >
        {[
          'cellIs',
          'containsText',
          'duplicate',
          'unique',
          'top10',
          'aboveAverage',
          'expression',
        ].map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </ChoiceSelect>
      {cfType === 'cellIs' && (
        <ChoiceSelect
          aria-label={t('sheet.rules.operator')}
          className={inputCls}
          value={cfOperator}
          onValueChange={(e) => setCfOperator(e)}
        >
          {[
            'greaterThan',
            'lessThan',
            'between',
            'notBetween',
            'equal',
            'notEqual',
            'greaterThanOrEqual',
            'lessThanOrEqual',
          ].map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </ChoiceSelect>
      )}
      <Input
        aria-label={t('sheet.rules.value')}
        className={inputCls}
        placeholder={t('sheet.rules.value')}
        value={cfValue}
        onChange={(e) => setCfValue(e.target.value)}
      />
      {(cfOperator === 'between' || cfOperator === 'notBetween') && cfType === 'cellIs' && (
        <Input
          aria-label={t('sheet.rules.value2')}
          className={inputCls}
          placeholder={t('sheet.rules.value2')}
          value={cfValue2}
          onChange={(e) => setCfValue2(e.target.value)}
        />
      )}
      <label className="flex items-center gap-1 text-xs">
        <Checkbox checked={cfStop} onCheckedChange={(e) => setCfStop(e)} />
        {t('sheet.rules.stopIfTrue')}
      </label>
      <div className="flex gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={`${btnCls} flex-1`}
          onClick={() => {
            const range = parseA1Range(cfRange);
            if (!range) return commit(null, '');
            commit(
              addConditionalFormat(workbook, sheetId, {
                range,
                type: cfType as never,
                ...(cfType === 'cellIs' ? { operator: cfOperator as never } : {}),
                formulae: [cfValue, cfValue2].filter((v) => v.trim()),
                ...(cfType === 'containsText' ? { text: cfValue } : {}),
                ...(cfType === 'top10' ? { rank: Math.max(1, Number(cfValue) || 10) } : {}),
                priority: 1,
                stopIfTrue: cfStop,
                style: { bg: '#ffc7ce', color: '#9c0006' },
              }),
              t('sheet.rules.added'),
            );
          }}
        >
          {t('sheet.rules.addRule')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            commit(clearConditionalFormats(workbook, sheetId), t('sheet.rules.cleared'))
          }
        >
          {t('sheet.rules.clear')}
        </Button>
      </div>

      <p className={headCls}>{t('sheet.rules.validation')}</p>
      {(sheet?.dataValidations ?? []).map((rule, i) => (
        <div
          key={`dv-${formatA1Range(rule.range)}-${rule.type}-${rule.operator ?? ''}-${rule.formulae.join(' ')}`}
          className="flex items-center gap-1 text-xs"
        >
          <span className="min-w-0 flex-1 truncate">
            {formatA1Range(rule.range)} {rule.type}
            {rule.operator ? ` ${rule.operator}` : ''} {rule.formulae.join(' ')}
          </span>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={btnCls}
            onClick={() =>
              commit(removeDataValidation(workbook, sheetId, i), t('sheet.rules.deleted'))
            }
          >
            ×
          </Button>
        </div>
      ))}
      <Input
        aria-label={t('sheet.rules.range')}
        className={inputCls}
        value={dvRange}
        onChange={(e) => setDvRange(e.target.value)}
      />
      <ChoiceSelect
        aria-label={t('sheet.rules.type')}
        className={inputCls}
        value={dvType}
        onValueChange={(e) => setDvType(e)}
      >
        {['any', 'whole', 'decimal', 'list', 'date', 'time', 'textLength', 'custom'].map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </ChoiceSelect>
      {dvType !== 'any' && dvType !== 'list' && dvType !== 'custom' && (
        <ChoiceSelect
          aria-label={t('sheet.rules.operator')}
          className={inputCls}
          value={dvOperator}
          onValueChange={(e) => setDvOperator(e)}
        >
          {[
            'between',
            'notBetween',
            'equal',
            'notEqual',
            'greaterThan',
            'lessThan',
            'greaterThanOrEqual',
            'lessThanOrEqual',
          ].map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </ChoiceSelect>
      )}
      <Input
        aria-label={t('sheet.rules.value')}
        className={inputCls}
        placeholder={dvType === 'list' ? '"a,b,c" / $A$1:$A$3 / Name' : t('sheet.rules.value')}
        value={dvValue}
        onChange={(e) => setDvValue(e.target.value)}
      />
      {(dvOperator === 'between' || dvOperator === 'notBetween') && dvType !== 'list' && (
        <Input
          aria-label={t('sheet.rules.value2')}
          className={inputCls}
          placeholder={t('sheet.rules.value2')}
          value={dvValue2}
          onChange={(e) => setDvValue2(e.target.value)}
        />
      )}
      <label className="flex items-center gap-1 text-xs">
        <Checkbox checked={dvIgnoreBlank} onCheckedChange={(e) => setDvIgnoreBlank(e)} />
        {t('sheet.rules.ignoreBlank')}
      </label>
      <Input
        aria-label={t('sheet.rules.prompt')}
        className={inputCls}
        placeholder={t('sheet.rules.prompt')}
        value={dvPrompt}
        onChange={(e) => setDvPrompt(e.target.value)}
      />
      <Input
        aria-label={t('sheet.rules.errorMessage')}
        className={inputCls}
        placeholder={t('sheet.rules.errorMessage')}
        value={dvError}
        onChange={(e) => setDvError(e.target.value)}
      />
      <ChoiceSelect
        aria-label={t('sheet.rules.errorStyle')}
        className={inputCls}
        value={dvErrorStyle}
        onValueChange={(e) => setDvErrorStyle(e)}
      >
        {['stop', 'warning', 'information'].map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </ChoiceSelect>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() => {
          const range = parseA1Range(dvRange);
          if (!range) return commit(null, '');
          commit(
            addDataValidation(workbook, sheetId, {
              range,
              type: dvType as never,
              ...(dvType !== 'any' && dvType !== 'list' && dvType !== 'custom'
                ? { operator: dvOperator as never }
                : {}),
              formulae: [dvValue, dvValue2].filter((v) => v.trim()),
              allowBlank: dvIgnoreBlank,
              showDropDown: dvType === 'list',
              ...(dvPrompt.trim() ? { prompt: dvPrompt.trim() } : {}),
              ...(dvError.trim() ? { error: dvError.trim() } : {}),
              errorStyle: dvErrorStyle as never,
            }),
            t('sheet.rules.added'),
          );
        }}
      >
        {t('sheet.rules.addRule')}
      </Button>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          void evaluate(workbook)
            .then((r) => {
              setInvalid(r.invalid);
              toast.add({
                type: r.invalid.length ? 'error' : 'success',
                title: `${t('sheet.rules.matches')}: ${r.matches} · ${t('sheet.rules.invalidCells')}: ${r.invalid.length}`,
              });
            })
            .catch((e: Error) => toast.add({ type: 'error', title: e.message }))
        }
      >
        {t('sheet.rules.circleInvalid')}
      </Button>
      {invalid !== null && (
        <p className="px-1 text-xs text-muted-foreground">
          {invalid.length ? invalid.join(', ') : t('sheet.rules.noInvalid')}
        </p>
      )}
      <Button variant="outline" size="sm" type="button" className={btnCls} onClick={refresh}>
        {t('sheet.rules.refresh')}
      </Button>
    </div>
  );
}
