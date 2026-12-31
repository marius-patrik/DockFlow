import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SheetFindHit, SheetGoToSpecialKind } from '../../functions/sheet-find-replace';
import type { SheetWorkbook } from '../../functions/sheet-model';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

const SPECIAL_KINDS: SheetGoToSpecialKind[] = [
  'constants',
  'formulas',
  'blanks',
  'lastCell',
  'currentRegion',
  'rowDifferences',
  'columnDifferences',
  'precedents',
  'dependents',
  'conditionalFormats',
  'dataValidation',
];

interface FindOptions {
  query: string;
  matchCase: boolean;
  entireCell: boolean;
  lookIn: 'values' | 'formulas';
}

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  find: (workbook: SheetWorkbook, options: FindOptions) => Promise<SheetFindHit[]>;
  replace: (
    workbook: SheetWorkbook,
    options: FindOptions & { replacement: string },
  ) => Promise<{ workbook: SheetWorkbook; replaced: number }>;
  goTo: (workbook: SheetWorkbook, target: string) => Promise<string | null>;
  goToSpecial: (
    workbook: SheetWorkbook,
    kind: SheetGoToSpecialKind,
    ref: string,
  ) => Promise<string[]>;
}

/**
 * Find & Replace / Go To / Go To Special for the Sheet sidebar
 * (slice 7). Searching and replacing run server-side; this renders
 * options and results and applies the returned workbook.
 */
export function SheetFindSection({ snapshot, apply, find, replace, goTo, goToSpecial }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [entireCell, setEntireCell] = useState(false);
  const [lookIn, setLookIn] = useState<'values' | 'formulas'>('values');
  const [target, setTarget] = useState('A1');
  const [kind, setKind] = useState<SheetGoToSpecialKind>('constants');
  const [results, setResults] = useState<string[]>([]);

  const options = (): FindOptions => ({ query, matchCase, entireCell, lookIn });

  const run = async (fn: (workbook: SheetWorkbook) => Promise<void>) => {
    const workbook = snapshot();
    if (!workbook) return;
    try {
      await fn(workbook);
    } catch (error) {
      toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
    }
  };

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.find.title')}</p>
      <Input
        className={inputCls}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('sheet.find.query')}
        aria-label={t('sheet.find.query')}
      />
      <Input
        className={inputCls}
        value={replacement}
        onChange={(e) => setReplacement(e.target.value)}
        placeholder={t('sheet.find.replacement')}
        aria-label={t('sheet.find.replacement')}
      />
      <label className="flex items-center gap-1.5 text-xs">
        <Checkbox checked={matchCase} onCheckedChange={(e) => setMatchCase(e)} />
        {t('sheet.find.matchCase')}
      </label>
      <label className="flex items-center gap-1.5 text-xs">
        <Checkbox checked={entireCell} onCheckedChange={(e) => setEntireCell(e)} />
        {t('sheet.find.entireCell')}
      </label>
      <ChoiceSelect
        className={inputCls}
        value={lookIn}
        onValueChange={(e) => setLookIn(e as 'values' | 'formulas')}
        aria-label={t('sheet.find.lookIn')}
      >
        <option value="values">{t('sheet.find.values')}</option>
        <option value="formulas">{t('sheet.find.formulas')}</option>
      </ChoiceSelect>
      <div className="flex gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            void run(async (workbook) => {
              const hits = await find(workbook, options());
              setResults(hits.map((h) => `${h.sheet}!${h.ref} — ${h.text}`));
              toast.add({
                type: 'success',
                title: t('sheet.find.found', { count: hits.length }),
              });
            })
          }
        >
          {t('sheet.find.findAll')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            void run(async (workbook) => {
              const r = await replace(workbook, { ...options(), replacement });
              apply(r.workbook);
              toast.add({
                type: 'success',
                title: t('sheet.find.replaced', { count: r.replaced }),
              });
            })
          }
        >
          {t('sheet.find.replaceAll')}
        </Button>
      </div>
      <p className={headCls}>{t('sheet.find.goTo')}</p>
      <div className="flex gap-1.5">
        <Input
          className={inputCls}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          aria-label={t('sheet.find.goTo')}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={`${btnCls} shrink-0`}
          onClick={() =>
            void run(async (workbook) => {
              const resolved = await goTo(workbook, target);
              setResults(resolved ? [resolved] : []);
              if (!resolved) toast.add({ type: 'error', title: t('sheet.find.notFound') });
            })
          }
        >
          {t('sheet.find.go')}
        </Button>
      </div>
      <ChoiceSelect
        className={inputCls}
        value={kind}
        onValueChange={(e) => setKind(e as SheetGoToSpecialKind)}
        aria-label={t('sheet.find.special')}
      >
        {SPECIAL_KINDS.map((k) => (
          <option key={k} value={k}>
            {t(`sheet.find.kind.${k}`)}
          </option>
        ))}
      </ChoiceSelect>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          void run(async (workbook) => {
            const refs = await goToSpecial(workbook, kind, target);
            setResults(refs);
            toast.add({ type: 'success', title: t('sheet.find.found', { count: refs.length }) });
          })
        }
      >
        {t('sheet.find.special')}
      </Button>
      {results.length > 0 && (
        <div className="max-h-48 overflow-y-auto inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs">
          {results.slice(0, 200).map((r) => (
            <p key={r} className="truncate font-mono">
              {r}
            </p>
          ))}
          {results.length > 200 && <p className="text-muted-foreground">…{results.length - 200}</p>}
        </div>
      )}
    </div>
  );
}
