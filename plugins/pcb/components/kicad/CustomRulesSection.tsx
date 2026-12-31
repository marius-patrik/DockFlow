import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Board } from '../../functions/board';
import type { BoardDesignSetup } from '../../functions/board-setup';
import {
  CUSTOM_RULE_CONSTRAINTS,
  CUSTOM_RULES_EXAMPLE,
  emptyRuleItem,
  parseCustomRules,
  type RuleItemType,
  resolveCustomConstraints,
  serializeCustomRules,
} from '../../functions/custom-rules';
import { downloadBoardFiles } from '../../functions/download-board-files';

const TYPES: RuleItemType[] = [
  'track',
  'via',
  'pad',
  'zone',
  'footprint',
  'graphic',
  'text',
  'hole',
];

/** Token spans for the highlighted preview (keywords/strings/numbers/comments). */
function highlight(text: string) {
  const pattern =
    /(#[^\n]*)|("(?:[^"\\]|\\.)*")|\b(version|rule|condition|constraint|min|opt|max)\b|(-?\d+(?:\.\d+)?(?:mm|mil|in)?)/g;
  const parts: Array<{ text: string; className: string }> = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ text: text.slice(last, index), className: '' });
    const className = match[1]
      ? 'text-muted-foreground italic'
      : match[2]
        ? 'text-success'
        : match[3]
          ? 'font-semibold text-info'
          : 'text-warning';
    parts.push({ text: match[0], className });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), className: '' });
  return parts;
}

/**
 * Custom design rules editor (slice 35): `.kicad_dru` text with
 * syntax-highlighted preview, live line-numbered errors, constraint
 * catalogue, import/export, and an item-pair rule tester showing
 * matching rules + winning constraints. The text persists on the
 * design setup; DRC enforces it server-side.
 */
export function CustomRulesSection({
  board,
  setup,
  onSetup,
}: {
  board: Board;
  setup: BoardDesignSetup;
  onSetup: (setup: BoardDesignSetup) => void;
}) {
  const { t } = useTranslation();
  const text = setup.customRules ?? '';
  const parsed = useMemo(() => parseCustomRules(text), [text]);
  const [aType, setAType] = useState<RuleItemType>('track');
  const [aNet, setANet] = useState('');
  const [aClass, setAClass] = useState('Default');
  const [bType, setBType] = useState<RuleItemType>('track');
  const [bNet, setBNet] = useState('');
  const [bClass, setBClass] = useState('Default');
  const [exportSubmitted, setExportSubmitted] = useState(false);
  const resolution = useMemo(
    () =>
      resolveCustomConstraints(
        parsed.rules,
        emptyRuleItem({ type: aType, net: aNet, netClass: aClass }),
        emptyRuleItem({ type: bType, net: bNet, netClass: bClass }),
        board,
      ),
    [parsed.rules, aType, aNet, aClass, bType, bNet, bClass, board],
  );
  const setText = (customRules: string) => onSetup({ ...setup, customRules });
  const exportErrors = exportSubmitted
    ? validateRequiredText(
        [{ fieldId: 'kicad-custom-rules', label: t('kicadRules.title'), value: text }],
        t('formFieldRequired'),
      )
    : [];
  const exportError = exportErrors[0]?.message;
  const submitExport = () => {
    setExportSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: 'kicad-custom-rules', label: t('kicadRules.title'), value: text }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    setExportSubmitted(false);
    downloadBoardFiles([{ filename: 'board.kicad_dru', content: text }]);
  };

  const testerFields = (
    label: string,
    type: RuleItemType,
    setType: (type: RuleItemType) => void,
    net: string,
    setNet: (net: string) => void,
    netClass: string,
    setNetClass: (netClass: string) => void,
  ) => (
    <div className="flex items-center gap-1">
      <span className="w-4 text-xs font-medium">{label}</span>
      <ChoiceSelect
        aria-label={t('kicadRules.itemType')}
        className="h-7 rounded-md border bg-transparent px-1 text-xs"
        value={type}
        onValueChange={(event) => setType(event as RuleItemType)}
      >
        {TYPES.map((entry) => (
          <option key={entry} value={entry}>
            {entry}
          </option>
        ))}
      </ChoiceSelect>
      <Input
        className="h-7"
        placeholder={t('kicadRules.net')}
        value={net}
        onChange={(event) => setNet(event.target.value)}
      />
      <ChoiceSelect
        aria-label={t('kicadRules.netClass')}
        className="h-7 rounded-md border bg-transparent px-1 text-xs"
        value={netClass}
        onValueChange={(event) => setNetClass(event)}
      >
        {setup.netClasses.map((entry) => (
          <option key={entry.name} value={entry.name}>
            {entry.name}
          </option>
        ))}
      </ChoiceSelect>
    </div>
  );

  return (
    <div className="mt-2 border-t pt-2">
      <label htmlFor="kicad-custom-rules" className="text-xs font-medium text-muted-foreground">
        {t('kicadRules.title')}
        <RequiredMark />
      </label>
      <div className="mt-1">
        <FormErrorSummary errors={exportErrors} />
      </div>
      <Textarea
        id="kicad-custom-rules"
        aria-required
        aria-invalid={exportError ? true : undefined}
        aria-describedby={exportError ? 'kicad-custom-rules-error' : undefined}
        className="mt-1 h-36 w-full rounded-md border bg-transparent p-2 font-mono text-xs"
        spellCheck={false}
        placeholder={CUSTOM_RULES_EXAMPLE}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {exportError ? (
        <p id="kicad-custom-rules-error" className="mt-1 text-xs text-destructive">
          {exportError}
        </p>
      ) : null}
      {text.trim() && (
        <pre
          aria-hidden
          className="mt-1 max-h-36 overflow-auto rounded-md border bg-muted/40 p-2 font-mono text-xs whitespace-pre-wrap"
        >
          {withContentKeys(highlight(text), (part) => `${part.className}:${part.text}`).map(
            ({ key, item: part }) => (
              <span key={key} className={part.className}>
                {part.text}
              </span>
            ),
          )}
        </pre>
      )}
      {parsed.errors.map((error) => (
        <p
          key={`${error.line}-${error.column}-${error.message}`}
          className="mt-1 text-xs text-destructive"
        >
          {t('kicadRules.errorLine', { line: error.line, message: error.message })}
        </p>
      ))}
      {text.trim() && parsed.errors.length === 0 && (
        <p className="mt-1 text-xs text-muted-foreground">
          {t('kicadRules.valid', { count: parsed.rules.length })}
        </p>
      )}
      <div className="mt-1 flex flex-wrap gap-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setText(CUSTOM_RULES_EXAMPLE)}
        >
          {t('kicadRules.loadExample')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={parsed.rules.length === 0}
          onClick={() => setText(serializeCustomRules(parsed.rules))}
        >
          {t('kicadRules.format')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={submitExport}>
          {t('kicadRules.export')}
        </Button>
        <label className="inline-flex h-7 cursor-pointer items-center rounded-md px-2 text-xs hover:bg-accent">
          {t('kicadRules.import')}
          <input
            type="file"
            accept=".kicad_dru,text/plain"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void file.text().then(setText);
              event.target.value = '';
            }}
          />
        </label>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {CUSTOM_RULE_CONSTRAINTS.map((entry) => entry.kind).join(' · ')}
      </p>
      <p className="mt-2 text-xs font-medium text-muted-foreground">{t('kicadRules.tester')}</p>
      <div className="mt-1 flex flex-col gap-1">
        {testerFields('A', aType, setAType, aNet, setANet, aClass, setAClass)}
        {testerFields('B', bType, setBType, bNet, setBNet, bClass, setBClass)}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {resolution.matching.length > 0
          ? t('kicadRules.matching', { rules: resolution.matching.join(', ') })
          : t('kicadRules.noMatch')}
      </p>
      {Object.values(resolution.constraints).map((constraint) => (
        <p key={constraint.kind} className="text-xs text-muted-foreground">
          {constraint.kind}:{' '}
          {constraint.value ??
            (['min', 'opt', 'max'] as const)
              .filter((bound) => constraint[bound] !== undefined)
              .map(
                (bound) =>
                  `${bound} ${constraint[bound]}${constraint.kind === 'via_count' ? '' : 'mm'}`,
              )
              .join(' ')}{' '}
          ({constraint.rule})
        </p>
      ))}
    </div>
  );
}
