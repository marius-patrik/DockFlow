import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { MultiStepProgress } from '@dockflow/lib/components/MultiStepProgress';
import { MultiStepSummary } from '@dockflow/lib/components/MultiStepSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@dockflow/lib/components/ui/radio-group';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { addAddressField } from '@dockflow/plugin-document/functions/add-address-field';
import { addAddressRecord } from '@dockflow/plugin-document/functions/add-address-record';
import {
  addressBlock,
  ENVELOPES,
  findDuplicates,
  greetingLine,
  LABELS,
  labelSheet,
  MERGE_KINDS,
  type MergeKind,
  matchFields,
  normalizeRecipientTable,
  parseRecipientText,
  type RecipientTable,
  runMerge,
  validateRecipients,
  WIZARD_STEPS,
} from '@dockflow/plugin-document/functions/document/mailings';
import {
  applyMailingsBarEdit,
  findRecipient,
} from '@dockflow/plugin-document/functions/mailings-bar';
import {
  checkMerge,
  findInPreview,
  type MergeCheckReport,
} from '@dockflow/plugin-document/functions/mailings-check';
import {
  EDIT_FILTER_OPERATORS,
  type EditFilterCondition,
  type EditFilterOperator,
} from '@dockflow/plugin-document/functions/mailings-edit';
import type { RecipientSourceKind } from '@dockflow/plugin-document/functions/mailings-recipients';
import { applyRecipientSourceSelection } from '@dockflow/plugin-document/functions/mailings-select';
import { moveAddressField } from '@dockflow/plugin-document/functions/move-address-field';
import { removeAddressField } from '@dockflow/plugin-document/functions/remove-address-field';
import { removeAddressRecord } from '@dockflow/plugin-document/functions/remove-address-record';
import { renameAddressField } from '@dockflow/plugin-document/functions/rename-address-field';
import { setAddressCell } from '@dockflow/plugin-document/functions/set-address-cell';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '../pdf/animated-icon';

/** Mailings bar (§8): wizard, recipients, fields, preview, finish, envelopes/labels. */
const SELECT_CLASS = 'h-7 rounded-md border border-border bg-background px-1 text-xs';
const SAMPLE =
  'FirstName,LastName,Address1,City,PostalCode,Email\nJán,Novák,Hlavná 1,Bratislava,811 01,jan@example.sk\nEva,Horváthová,Štúrova 2,Košice,040 01,eva@example.sk';

export function DocumentMailingsBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<MergeKind>('letters');
  const [step, setStep] = useState(0);
  const [table, setTable] = useState<RecipientTable>(() => parseRecipientText(SAMPLE));
  const [csv, setCsv] = useState(SAMPLE);
  const [index, setIndex] = useState(0);
  const [highlight, setHighlight] = useState(true);
  const [envelopeId, setEnvelopeId] = useState('dl');
  const [labelId, setLabelId] = useState(LABELS[0]?.id ?? '');
  const [returnAddress, setReturnAddress] = useState('');
  const [message, setMessage] = useState('');
  const [sourceKind, setSourceKind] = useState<RecipientSourceKind>('existing-list');
  const [editorOpen, setEditorOpen] = useState(false);
  const [newField, setNewField] = useState('');
  const [contactsJson, setContactsJson] = useState('');
  const [sourceIssues, setSourceIssues] = useState<string[]>([]);
  const [sortField, setSortField] = useState('');
  const [sortDescending, setSortDescending] = useState(false);
  const conditionSeq = useRef(1);
  const [conditions, setConditions] = useState<(EditFilterCondition & { rowId: number })[]>([
    { rowId: 0, field: '', operator: 'contains', value: '' },
  ]);
  const [excludeDuplicates, setExcludeDuplicates] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [previewQuery, setPreviewQuery] = useState('');
  const [previewPosition, setPreviewPosition] = useState(-1);
  const [checkState, setCheckState] = useState<{
    table: RecipientTable;
    report: MergeCheckReport;
  } | null>(null);
  const mapping = useMemo(() => matchFields(table.fields), [table]);
  const record = table.records[index] ?? {};
  const issues = useMemo(() => validateRecipients(table), [table]);
  const duplicateGroups = useMemo(() => findDuplicates(table), [table]);
  const checkReport = checkState?.table === table ? checkState.report : null;
  const previewDocument = checkReport?.documents.find((d) => d.index === index)?.text;
  const insert = (text: string) => editor.chain().focus().insertContent(text).run();
  const includedCount = table.included.filter(Boolean).length;
  const stepLabels: Record<(typeof WIZARD_STEPS)[number], string> = {
    'document-type': t('document.mailStepDocumentType', 'Document type'),
    'starting-document': t('document.mailStepStartingDocument', 'Starting document'),
    recipients: t('document.mailStepRecipients', 'Recipients'),
    'write-letter': t('document.mailStepWriteLetter', 'Write'),
    preview: t('document.mailStepPreview', 'Preview'),
    finish: t('document.mailStepFinish', 'Finish'),
  };
  const wizardSteps = WIZARD_STEPS.map((id) => ({ id, label: stepLabels[id] }));
  // Recipient records carry no id: key rows by their field values, with an
  // occurrence suffix so exact duplicate recipients stay distinct rows.
  const seenRecipients = new Map<string, number>();
  const recipientRows = table.records.map((record, i) => {
    const identity = JSON.stringify(table.fields.map((field) => record[field] ?? ''));
    const occurrence = seenRecipients.get(identity) ?? 0;
    seenRecipients.set(identity, occurrence + 1);
    return { record, index: i, key: `${identity}#${occurrence}` };
  });

  const operatorLabels: Record<EditFilterOperator, string> = {
    equals: t('document.mailOpEquals', 'equals'),
    'not-equals': t('document.mailOpNotEquals', 'not equal to'),
    'less-than': t('document.mailOpLessThan', 'less than'),
    'greater-than': t('document.mailOpGreaterThan', 'greater than'),
    'less-or-equal': t('document.mailOpLessOrEqual', 'less than or equal to'),
    'greater-or-equal': t('document.mailOpGreaterOrEqual', 'greater than or equal to'),
    blank: t('document.mailOpBlank', 'is blank'),
    'not-blank': t('document.mailOpNotBlank', 'is not blank'),
    contains: t('document.mailOpContains', 'contains'),
    'not-contains': t('document.mailOpNotContains', 'does not contain'),
  };
  const updateCondition = (at: number, patch: Partial<EditFilterCondition>) =>
    setConditions(conditions.map((c, i) => (i === at ? { ...c, ...patch } : c)));
  const applyEdit = () => {
    const result = applyMailingsBarEdit(table, {
      sortField,
      sortDescending,
      conditions,
      excludeDuplicates,
    });
    setTable(result.table);
    setIndex(0);
    setPreviewPosition(-1);
    setMessage(
      t(
        'document.mailEditApplied',
        'Shown: {{shown}}, filtered out: {{filtered}}, duplicates excluded: {{duplicates}}',
        {
          shown: result.view.length,
          filtered: result.filteredOut.length,
          duplicates: result.excludedDuplicates.length,
        },
      ),
    );
  };
  const runCheck = () => {
    const report = checkMerge(editor.getText({ blockSeparator: '\n' }), table);
    setCheckState({ table, report });
    return report;
  };
  const findInList = () => {
    const hit = findRecipient(table, findQuery, index);
    if (hit === null) setMessage(t('document.mailFindNotFound', 'No recipient matches'));
    else setIndex(hit);
  };
  const findInMergedPreview = () => {
    const report = runCheck();
    const hit = findInPreview(report.documents, previewQuery, previewPosition);
    if (hit === null) setMessage(t('document.mailFindNotFound', 'No recipient matches'));
    else {
      setPreviewPosition(hit.position);
      setIndex(hit.index);
    }
  };

  const finish = () => {
    const template = editor.getText({ blockSeparator: '\n' });
    const result = runMerge(template, table);
    const blob = new Blob([result.documents.map((d) => d.text).join('\n\n---\n\n')], {
      type: 'text/plain',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'merged-documents.txt';
    a.click();
    URL.revokeObjectURL(url);
    setMessage(
      t('document.mailMerged', '{{count}} documents merged, {{skipped}} skipped', {
        count: result.documents.length,
        skipped: result.skipped.length,
      }),
    );
  };

  const applySource = (selection: Parameters<typeof applyRecipientSourceSelection>[0]) => {
    const outcome = applyRecipientSourceSelection(selection);
    setSourceIssues(outcome.issues);
    if (outcome.table) {
      setTable(outcome.table);
      setIndex(0);
    }
    return outcome;
  };

  const editList = (result: { table: RecipientTable; issues: string[] }) => {
    setSourceIssues(result.issues);
    if (result.issues.length === 0) setTable(result.table);
  };

  const insertLabels = () => {
    const label = LABELS.find((l) => l.id === labelId) ?? LABELS[0];
    if (!label) return;
    const addresses = table.records
      .filter((_, i) => table.included[i])
      .map((r) => addressBlock(r, mapping));
    const sheet = labelSheet(label, addresses);
    insert(sheet.map((row) => row.join(' | ')).join('\n'));
  };

  return (
    <div className="flex shrink-0 flex-col gap-2 border-b border-border bg-(--shell-background) px-2 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <strong>{t('document.mailings', 'Mailings')}</strong>
        <ChoiceSelect
          aria-label={t('document.mailKind', 'Merge type')}
          className={SELECT_CLASS}
          value={kind}
          onValueChange={(e) => setKind(e as MergeKind)}
        >
          {MERGE_KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </ChoiceSelect>
        {WIZARD_STEPS.map((s, i) => (
          <Button
            key={s}
            size="sm"
            variant={i === step ? 'default' : 'ghost'}
            onClick={() => setStep(i)}
          >
            {i + 1}. {stepLabels[s]}
          </Button>
        ))}
        <span className="ms-auto" />
        <Button
          size="sm"
          variant="ghost"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} />
        </Button>
      </div>
      <MultiStepProgress
        steps={wizardSteps}
        currentId={WIZARD_STEPS[step] ?? WIZARD_STEPS[0]}
        stepOfLabel={t('document.mailStepOf', 'Step {{current}} of {{total}}', {
          current: step + 1,
          total: WIZARD_STEPS.length,
        })}
      />
      <div className="flex items-center gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={step === 0}
          onClick={() => setStep(Math.max(0, step - 1))}
        >
          {t('document.mailBack', 'Back')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={step >= WIZARD_STEPS.length - 1}
          onClick={() => setStep(Math.min(WIZARD_STEPS.length - 1, step + 1))}
        >
          {t('document.mailNext', 'Next')}
        </Button>
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex flex-col gap-1">
          <span>{t('document.mailSelectRecipients', 'Select recipients')}</span>
          <RadioGroup
            className="flex flex-wrap gap-2"
            name="document-mail-source"
            value={sourceKind}
            onValueChange={(value) => setSourceKind(value as RecipientSourceKind)}
            aria-label={t('document.mailSelectRecipients', 'Select recipients')}
          >
            {(
              [
                ['new-list', t('document.mailSourceNew', 'Type a new list')],
                ['existing-list', t('document.mailSourceExisting', 'Use an existing list')],
                ['contacts', t('document.mailSourceContacts', 'Choose from contacts')],
              ] as [RecipientSourceKind, string][]
            ).map(([value, label]) => (
              <label
                key={value}
                htmlFor={`document-mail-source-${value}`}
                className="flex items-center gap-1"
              >
                <RadioGroupItem id={`document-mail-source-${value}`} value={value} />
                {label}
              </label>
            ))}
          </RadioGroup>
          {sourceKind === 'new-list' ? (
            <Button
              size="sm"
              onClick={() => {
                applySource({ kind: 'new-list' });
                setEditorOpen(true);
              }}
            >
              {t('document.mailCreateList', 'Create new address list')}
            </Button>
          ) : null}
          {sourceKind === 'existing-list' ? (
            <>
              <input
                type="file"
                aria-label={t('document.mailExistingFile', 'Existing recipient list file')}
                accept=".csv,.tsv,.txt,.xls,.xlsx,.xlsm,.mdb,.accdb,.pst,.ost"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const probe = applyRecipientSourceSelection({
                    kind: 'existing-list',
                    fileName: file.name,
                  });
                  if (probe.plan.route === 'parse-text')
                    applySource({
                      kind: 'existing-list',
                      fileName: file.name,
                      text: await file.text(),
                    });
                }}
              />
              <label className="flex flex-col gap-1">
                {t('document.mailRecipients', 'Recipients (CSV/TSV)')}
                <Textarea
                  className="h-20 w-72 rounded-md border border-border bg-background p-1"
                  value={csv}
                  onChange={(e) => setCsv(e.target.value)}
                />
              </label>
              <Button
                size="sm"
                onClick={() => {
                  setTable(parseRecipientText(csv));
                  setIndex(0);
                  setSourceIssues([]);
                }}
              >
                {t('document.mailLoadRecipients', 'Load recipients')}
              </Button>
            </>
          ) : null}
          {sourceKind === 'contacts' ? (
            <>
              <label className="flex flex-col gap-1">
                {t('document.mailContactsJson', 'Contacts (JSON list)')}
                <Textarea
                  className="h-20 w-72 rounded-md border border-border bg-background p-1"
                  value={contactsJson}
                  onChange={(e) => setContactsJson(e.target.value)}
                />
              </label>
              <Button size="sm" onClick={() => applySource({ kind: 'contacts', contactsJson })}>
                {t('document.mailLoadContacts', 'Load contacts')}
              </Button>
            </>
          ) : null}
          <Button size="sm" variant="outline" onClick={() => setEditorOpen(!editorOpen)}>
            {t('document.mailEditList', 'Edit address list')}
          </Button>
          {sourceIssues.length ? <span role="alert">{sourceIssues.join('; ')}</span> : null}
          {editorOpen ? (
            <div className="max-h-64 max-w-xl overflow-auto rounded-md border border-border p-1">
              <table>
                <thead>
                  <tr>
                    {table.fields.map((field, fi) => (
                      <th key={field} className="p-0.5 text-start font-normal">
                        <Input
                          aria-label={t('document.mailFieldName', 'Field name')}
                          defaultValue={field}
                          onBlur={(e) => {
                            const next = e.target.value.trim();
                            if (next && next !== field) {
                              const result = renameAddressField(table, field, next);
                              editList(result);
                              if (result.issues.length) e.target.value = field;
                            } else e.target.value = field;
                          }}
                        />
                        <div className="flex gap-0.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={t('document.mailMoveFieldLeft', 'Move field left')}
                            disabled={fi === 0}
                            onClick={() => editList(moveAddressField(table, field, fi - 1))}
                          >
                            ◀
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={t('document.mailMoveFieldRight', 'Move field right')}
                            disabled={fi === table.fields.length - 1}
                            onClick={() => editList(moveAddressField(table, field, fi + 1))}
                          >
                            ▶
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={t('document.mailRemoveField', 'Remove field')}
                            onClick={() => editList(removeAddressField(table, field))}
                          >
                            ✕
                          </Button>
                        </div>
                      </th>
                    ))}
                    <th className="p-0.5" />
                  </tr>
                </thead>
                <tbody>
                  {recipientRows.map(({ record: r, index: i, key }) => (
                    <tr key={key}>
                      {table.fields.map((field) => (
                        <td key={field} className="p-0.5">
                          <Input
                            aria-label={`${field} ${i + 1}`}
                            value={r[field] ?? ''}
                            onChange={(e) =>
                              editList(setAddressCell(table, i, field, e.target.value))
                            }
                          />
                        </td>
                      ))}
                      <td className="p-0.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t('document.mailRemoveRecord', 'Remove record')}
                          onClick={() => editList(removeAddressRecord(table, i))}
                        >
                          ✕
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex flex-wrap items-center gap-1 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => editList(addAddressRecord(table))}
                >
                  {t('document.mailAddRecord', 'Add record')}
                </Button>
                <Input
                  aria-label={t('document.mailNewField', 'New field name')}
                  placeholder={t('document.mailNewField', 'New field name')}
                  value={newField}
                  onChange={(e) => setNewField(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const result = addAddressField(table, newField);
                    editList(result);
                    if (result.issues.length === 0) setNewField('');
                  }}
                >
                  {t('document.mailAddField', 'Add field')}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
        <div className="flex max-w-md flex-col gap-1">
          <span>
            {includedCount}/{table.records.length} {t('document.mailIncluded', 'included')} ·{' '}
            {issues.length} {t('document.mailIssues', 'with issues')}
          </span>
          {recipientRows.map(({ record: r, index: i, key }) => (
            <label key={key} className="flex items-center gap-1">
              <Checkbox
                checked={table.included[i] ?? true}
                onCheckedChange={(e) =>
                  setTable(
                    normalizeRecipientTable({
                      ...table,
                      included: table.included.map((v, j) => (j === i ? e : v)),
                    }),
                  )
                }
              />
              <Button
                variant="plain"
                size="none"
                type="button"
                className={i === index ? 'font-semibold' : ''}
                onClick={() => setIndex(i)}
              >
                {Object.values(r).slice(0, 2).join(' ')}
              </Button>
            </label>
          ))}
          <div className="flex flex-col gap-1 border-t border-border pt-1">
            <span>{t('document.mailEditRecipients', 'Edit recipient list')}</span>
            <div className="flex flex-wrap items-center gap-1">
              <ChoiceSelect
                aria-label={t('document.mailSortBy', 'Sort by')}
                className={SELECT_CLASS}
                value={sortField}
                onValueChange={(e) => setSortField(e)}
              >
                <option value="">{t('document.mailSortNone', 'Sort by…')}</option>
                {table.fields.map((field) => (
                  <option key={field} value={field}>
                    {field}
                  </option>
                ))}
              </ChoiceSelect>
              <label className="flex items-center gap-1">
                <Checkbox checked={sortDescending} onCheckedChange={(e) => setSortDescending(e)} />
                {t('document.mailDescending', 'Descending')}
              </label>
            </div>
            {conditions.map((condition, ci) => (
              <div key={condition.rowId} className="flex flex-wrap items-center gap-1">
                {ci > 0 ? (
                  <ChoiceSelect
                    aria-label={t('document.mailFilterJoin', 'Join with')}
                    className={SELECT_CLASS}
                    value={condition.join ?? 'and'}
                    onValueChange={(e) => updateCondition(ci, { join: e === 'or' ? 'or' : 'and' })}
                  >
                    <option value="and">{t('document.mailFilterAnd', 'AND')}</option>
                    <option value="or">{t('document.mailFilterOr', 'OR')}</option>
                  </ChoiceSelect>
                ) : null}
                <ChoiceSelect
                  aria-label={t('document.mailFilterField', 'Filter field')}
                  className={SELECT_CLASS}
                  value={condition.field}
                  onValueChange={(e) => updateCondition(ci, { field: e })}
                >
                  <option value="">{t('document.mailFilterField', 'Filter field')}</option>
                  {table.fields.map((field) => (
                    <option key={field} value={field}>
                      {field}
                    </option>
                  ))}
                </ChoiceSelect>
                <ChoiceSelect
                  aria-label={t('document.mailFilterOperator', 'Filter operator')}
                  className={SELECT_CLASS}
                  value={condition.operator}
                  onValueChange={(e) => updateCondition(ci, { operator: e as EditFilterOperator })}
                >
                  {EDIT_FILTER_OPERATORS.map((operator) => (
                    <option key={operator} value={operator}>
                      {operatorLabels[operator]}
                    </option>
                  ))}
                </ChoiceSelect>
                <Input
                  aria-label={t('document.mailFilterValue', 'Filter value')}
                  placeholder={t('document.mailFilterValue', 'Filter value')}
                  disabled={condition.operator === 'blank' || condition.operator === 'not-blank'}
                  value={condition.value ?? ''}
                  onChange={(e) => updateCondition(ci, { value: e.target.value })}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('document.mailRemoveCondition', 'Remove condition')}
                  onClick={() => setConditions(conditions.filter((_, i) => i !== ci))}
                >
                  ✕
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setConditions([
                    ...conditions,
                    {
                      rowId: conditionSeq.current++,
                      field: '',
                      operator: 'contains',
                      value: '',
                      join: 'and',
                    },
                  ])
                }
              >
                {t('document.mailAddCondition', 'Add condition')}
              </Button>
              <label className="flex items-center gap-1">
                <Checkbox
                  checked={excludeDuplicates}
                  onCheckedChange={(e) => setExcludeDuplicates(e)}
                />
                {t('document.mailExcludeDuplicates', 'Exclude duplicates')}
              </label>
              <Button size="sm" variant="outline" onClick={applyEdit}>
                {t('document.mailApplyEdit', 'Apply sort & filter')}
              </Button>
            </div>
            <span>
              {duplicateGroups.length
                ? t('document.mailDuplicates', 'Duplicate groups: {{groups}}', {
                    groups: duplicateGroups
                      .map((group) => group.map((i) => i + 1).join(', '))
                      .join(' · '),
                  })
                : t('document.mailNoDuplicates', 'No duplicates')}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <Input
                aria-label={t('document.mailFindRecipient', 'Find recipient')}
                placeholder={t('document.mailFindRecipient', 'Find recipient')}
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
              />
              <Button size="sm" variant="outline" onClick={findInList}>
                {t('document.mailFind', 'Find')}
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {table.fields.map((field) => (
              <Button key={field} size="sm" variant="outline" onClick={() => insert(`«${field}»`)}>
                «{field}»
              </Button>
            ))}
            <Button size="sm" variant="outline" onClick={() => insert('«AddressBlock»')}>
              {t('document.mailAddressBlock', 'Address block')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => insert('«GreetingLine»')}>
              {t('document.mailGreeting', 'Greeting line')}
            </Button>
            <label className="flex items-center gap-1">
              <Checkbox checked={highlight} onCheckedChange={(e) => setHighlight(e)} />
              {t('document.mailHighlight', 'Highlight fields')}
            </label>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => setIndex(0)}>
              |◀
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setIndex(Math.max(0, index - 1))}>
              ◀
            </Button>
            <span>
              {table.records.length ? index + 1 : 0}/{table.records.length}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setIndex(Math.min(table.records.length - 1, index + 1))}
            >
              ▶
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setIndex(table.records.length - 1)}>
              ▶|
            </Button>
          </div>
          <pre
            data-highlight-active={highlight || undefined}
            className="rounded p-2 whitespace-pre-wrap"
          >
            {previewDocument ??
              `${addressBlock(record, mapping, { country: true })}\n${greetingLine(record, mapping)}`}
          </pre>
          <div className="flex flex-wrap items-center gap-1">
            <Input
              aria-label={t('document.mailFindInPreview', 'Find recipient in preview')}
              placeholder={t('document.mailFindInPreview', 'Find recipient in preview')}
              value={previewQuery}
              onChange={(e) => setPreviewQuery(e.target.value)}
            />
            <Button size="sm" variant="outline" onClick={findInMergedPreview}>
              {t('document.mailFind', 'Find')}
            </Button>
            <Button size="sm" variant="outline" onClick={runCheck}>
              {t('document.mailAutoCheck', 'Auto-check for errors')}
            </Button>
          </div>
          {checkReport ? (
            <div role="status" className="flex flex-col gap-0.5">
              <span>
                {checkReport.ok
                  ? t('document.mailCheckOk', 'Checked {{checked}}: no errors', {
                      checked: checkReport.checked,
                    })
                  : t('document.mailCheckErrors', 'Checked {{checked}}: errors found', {
                      checked: checkReport.checked,
                    })}
              </span>
              {checkReport.unknownFields.length ? (
                <span>
                  {t('document.mailCheckUnknown', 'Unknown fields: {{fields}}', {
                    fields: checkReport.unknownFields.join(', '),
                  })}
                </span>
              ) : null}
              {checkReport.issues.map((issue) => (
                <span key={issue.index}>
                  {t('document.mailCheckIssue', 'Record {{index}}: {{problems}}', {
                    index: issue.index + 1,
                    problems: issue.problems.join(', '),
                  })}
                </span>
              ))}
            </div>
          ) : null}
          <MultiStepSummary
            title={t('document.mailSummary', 'Before you merge')}
            rows={[
              { label: t('document.mailSummaryKind', 'Merge type'), value: kind },
              {
                label: t('document.mailSummaryRecipients', 'Recipients included'),
                value: `${includedCount}/${table.records.length}`,
              },
              {
                label: t('document.mailSummaryIssues', 'Recipients with issues'),
                value: String(issues.length),
              },
            ]}
          />
          <Button size="sm" onClick={finish}>
            {t('document.mailFinish', 'Finish & merge (download)')}
          </Button>
          {message ? <span>{message}</span> : null}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="document-mail-return" className="flex flex-col gap-1">
            {t('document.mailReturn', 'Return address')}
            <Input
              id="document-mail-return"
              value={returnAddress}
              onChange={(e) => setReturnAddress(e.target.value)}
            />
          </label>
          <div className="flex gap-1">
            <ChoiceSelect
              aria-label={t('document.mailEnvelope', 'Envelope')}
              className={SELECT_CLASS}
              value={envelopeId}
              onValueChange={(e) => setEnvelopeId(e)}
            >
              {ENVELOPES.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.label} {e.widthMm}×{e.heightMm}mm
                </option>
              ))}
            </ChoiceSelect>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                insert(`${returnAddress}\n\n${addressBlock(record, mapping, { country: true })}`)
              }
            >
              {t('document.mailAddEnvelope', 'Add envelope')}
            </Button>
          </div>
          <div className="flex gap-1">
            <ChoiceSelect
              aria-label={t('document.mailLabels', 'Labels')}
              className={SELECT_CLASS}
              value={labelId}
              onValueChange={(e) => setLabelId(e)}
            >
              {LABELS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.vendor} {l.product}
                </option>
              ))}
            </ChoiceSelect>
            <Button size="sm" variant="outline" onClick={insertLabels}>
              {t('document.mailInsertLabels', 'Insert labels')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
