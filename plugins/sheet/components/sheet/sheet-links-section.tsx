import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { listHyperlinks } from '@dockflow/lib/list-hyperlinks';
import { searchSymbols } from '@dockflow/lib/search-symbols';
import type { HyperlinkAction } from '@dockflow/plugin-sheet/functions/sheet-links';
import type {
  SheetHyperlinkKind,
  SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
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
  setHyperlink: (
    workbook: SheetWorkbook,
    input: {
      range: string;
      kind: SheetHyperlinkKind;
      target: string;
      display?: string | undefined;
      tooltip?: string | undefined;
      subject?: string | undefined;
    },
  ) => Result;
  removeHyperlinks: (
    workbook: SheetWorkbook,
    range: string,
  ) => Promise<{ workbook: SheetWorkbook; removed: number }>;
  detectHyperlinks: (
    workbook: SheetWorkbook,
  ) => Promise<{ workbook: SheetWorkbook; created: number }>;
  resolveHyperlink: (
    workbook: SheetWorkbook,
    sheetName: string,
    cell: string,
  ) => Promise<{ action: HyperlinkAction }>;
  insertSymbol: (workbook: SheetWorkbook, cell: string, symbol: string) => Result;
  followAction: (action: HyperlinkAction) => void;
}

const KINDS: SheetHyperlinkKind[] = ['web', 'email', 'file', 'place', 'newDocument'];

/**
 * Insert > Links & Symbols for the Sheet sidebar (slice 15):
 * hyperlink insert/edit/remove/follow, auto-detect, symbol and
 * emoji picker with recently used. All processing runs server-side;
 * the catalogue search here only filters the picker display.
 */
export function SheetLinksSection(props: Props) {
  const { t } = useTranslation();
  const [range, setRange] = useState('A1');
  const [kind, setKind] = useState<SheetHyperlinkKind>('web');
  const [target, setTarget] = useState('');
  const [display, setDisplay] = useState('');
  const [tooltip, setTooltip] = useState('');
  const [subject, setSubject] = useState('');
  const [symbolQuery, setSymbolQuery] = useState('');
  const [refresh, setRefresh] = useState(0);
  const links = useMemo(() => {
    void refresh;
    const wb = props.peek();
    return wb ? listHyperlinks(wb).links : [];
  }, [props, refresh]);
  const recent = useMemo(() => {
    void refresh;
    return props.peek()?.recentSymbols ?? [];
  }, [props, refresh]);
  const symbols = useMemo(
    () => searchSymbols({ query: symbolQuery || undefined }).symbols.slice(0, 60),
    [symbolQuery],
  );

  const run = (action: (wb: SheetWorkbook) => Promise<unknown>, done?: string) => {
    const wb = props.snapshot();
    if (!wb) return;
    fireAndForget(
      'run sheet links action',
      (async () => {
        try {
          await action(wb);
          setRefresh((n) => n + 1);
          if (done) toast.add({ type: 'success', title: done });
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={headCls}>{t('sheet.links.title')}</p>
      <Input
        className={inputCls}
        value={range}
        onChange={(e) => setRange(e.target.value)}
        aria-label={t('sheet.links.range')}
        placeholder={t('sheet.links.range')}
      />
      <ChoiceSelect
        className={inputCls}
        value={kind}
        onValueChange={(e) => setKind(e as SheetHyperlinkKind)}
        aria-label={t('sheet.links.kind')}
      >
        {KINDS.map((value) => (
          <option key={value} value={value}>
            {t(`sheet.links.kind_${value}`)}
          </option>
        ))}
      </ChoiceSelect>
      <Input
        className={inputCls}
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        aria-label={t('sheet.links.target')}
        placeholder={t('sheet.links.target')}
      />
      <Input
        className={inputCls}
        value={display}
        onChange={(e) => setDisplay(e.target.value)}
        aria-label={t('sheet.links.display')}
        placeholder={t('sheet.links.display')}
      />
      <Input
        className={inputCls}
        value={tooltip}
        onChange={(e) => setTooltip(e.target.value)}
        aria-label={t('sheet.links.tooltip')}
        placeholder={t('sheet.links.tooltip')}
      />
      {kind === 'email' ? (
        <Input
          className={inputCls}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          aria-label={t('sheet.links.subject')}
          placeholder={t('sheet.links.subject')}
        />
      ) : null}
      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run(async (wb) => {
              const result = await props.setHyperlink(wb, {
                range,
                kind,
                target,
                display: display || undefined,
                tooltip: tooltip || undefined,
                subject: subject || undefined,
              });
              props.apply(result.workbook);
            }, t('sheet.links.done'))
          }
        >
          {t('sheet.links.insert')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run(async (wb) => {
              const result = await props.removeHyperlinks(wb, range);
              props.apply(result.workbook);
            }, t('sheet.links.done'))
          }
        >
          {t('sheet.links.remove')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run(async (wb) => {
              const result = await props.detectHyperlinks(wb);
              props.apply(result.workbook);
              toast.add({
                type: 'success',
                title: t('sheet.links.detected', { count: result.created }),
              });
            })
          }
        >
          {t('sheet.links.detect')}
        </Button>
      </div>
      {links.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">{t('sheet.links.empty')}</p>
      ) : (
        links.map((link) => (
          <div
            key={`${link.sheet}-${link.ref}-${link.source}`}
            className="flex items-center justify-between gap-1 px-1 text-xs"
          >
            <span className="min-w-0 truncate">
              {link.sheet}!{link.ref} · {link.display ?? link.target}
            </span>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() =>
                run(async (wb) => {
                  const result = await props.resolveHyperlink(wb, link.sheet, link.ref);
                  props.followAction(result.action);
                })
              }
            >
              {t('sheet.links.follow')}
            </Button>
          </div>
        ))
      )}
      <p className={headCls}>{t('sheet.links.symbols')}</p>
      <Input
        className={inputCls}
        value={symbolQuery}
        onChange={(e) => setSymbolQuery(e.target.value)}
        aria-label={t('sheet.links.symbolSearch')}
        placeholder={t('sheet.links.symbolSearch')}
      />
      {recent.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1 px-1">
          <span className="text-xs text-muted-foreground">{t('sheet.links.recent')}</span>
          {recent.map((symbol) => (
            <Button
              variant="outline"
              size="sm"
              key={symbol}
              type="button"
              className={btnCls}
              onClick={() =>
                run(async (wb) => {
                  const result = await props.insertSymbol(wb, range, symbol);
                  props.apply(result.workbook);
                }, t('sheet.links.done'))
              }
            >
              {symbol}
            </Button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-1">
        {symbols.map((symbol) => (
          <Button
            variant="outline"
            size="sm"
            key={`${symbol.subset}-${symbol.char}`}
            type="button"
            className={btnCls}
            aria-label={`${symbol.name} ${symbol.code}`}
            onClick={() =>
              run(async (wb) => {
                const result = await props.insertSymbol(wb, range, symbol.char);
                props.apply(result.workbook);
              }, t('sheet.links.done'))
            }
          >
            {symbol.char}
          </Button>
        ))}
      </div>
    </div>
  );
}
