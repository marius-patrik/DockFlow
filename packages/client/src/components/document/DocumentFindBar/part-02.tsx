import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import { ChevronDownIcon, XIcon } from 'lucide-animated';
import { ChevronUp } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DEFAULT_FIND_OPTIONS,
  type DocumentFindOptions,
  GO_TO_TARGETS,
  type GoToTarget,
} from '@/lib/document/find-replace';
import { parseGoTo } from '@/lib/document/parse-go-to';
import type { EditorFindMatch, Props } from './part-01';
import {
  AdvancedOptions,
  buildOptionLabels,
  clearFindHighlights,
  FindModeTab,
  FindResults,
  findEditorMatches,
  goToEditorTarget,
  replaceEditorMatches,
  setHighlights,
} from './part-01';

export function DocumentFindBar({ editor, mode, onModeChange, onClose, customStyles }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [options, setOptions] = useState<DocumentFindOptions>(DEFAULT_FIND_OPTIONS);
  const [formatFilter, setFormatFilter] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const [results, setResults] = useState<EditorFindMatch[]>([]);
  const [current, setCurrent] = useState(-1);
  const [message, setMessage] = useState('');
  const [goToKind, setGoToKind] = useState<GoToTarget>('page');
  const [goToValue, setGoToValue] = useState('');
  const queryRef = useRef<HTMLInputElement | null>(null);

  const optionLabels = buildOptionLabels(t);

  const refresh = useCallback(
    (keepCurrent = false) => {
      const found = query ? findEditorMatches(editor, query, options, formatFilter) : [];
      setResults(found);
      setCurrent((previous) => {
        const next = keepCurrent
          ? Math.min(previous, found.length - 1)
          : found.findIndex((match) => match.from >= editor.state.selection.from);
        return found.length ? Math.max(0, next) : -1;
      });
      return found;
    },
    [editor, query, options, formatFilter],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    setHighlights(
      editor,
      results.map((match, index) => ({
        from: match.from,
        to: match.to,
        current: index === current,
      })),
    );
  }, [editor, results, current]);

  // Re-run after edits (replace, typing in the document) so the
  // results list and highlights never go stale.
  useEffect(() => {
    const onUpdate = () => refresh(true);
    editor.on('update', onUpdate);
    return () => {
      editor.off('update', onUpdate);
    };
  }, [editor, refresh]);

  useEffect(() => {
    void [mode]; // trigger only: refocus when the bar switches mode
    queryRef.current?.focus();
    queryRef.current?.select();
  }, [mode]);

  const close = useCallback(() => {
    clearFindHighlights(editor);
    onClose();
    editor.commands.focus();
  }, [editor, onClose]);

  const jump = useCallback(
    (index: number) => {
      if (!results.length) return;
      const wrapped = ((index % results.length) + results.length) % results.length;
      const match = results[wrapped] as EditorFindMatch;
      setCurrent(wrapped);
      editor
        .chain()
        .focus()
        .setTextSelection({ from: match.from, to: Math.max(match.from, match.to) })
        .scrollIntoView()
        .run();
      queryRef.current?.focus();
    },
    [editor, results],
  );

  const replaceOne = useCallback(() => {
    const match = results[current] ?? results[0];
    if (!match) return;
    const index = results.indexOf(match);
    replaceEditorMatches(editor, [match], replacement);
    setMessage(t('document.replacedOne', 'Replaced 1 occurrence'));
    // The update listener refreshes results; land on the next match.
    requestAnimationFrame(() => jump(index));
  }, [editor, results, current, replacement, jump, t]);

  const replaceAll = useCallback(() => {
    const count = replaceEditorMatches(editor, results, replacement);
    setMessage(t('document.replacedCount', 'Replaced {{count}} occurrences', { count }));
  }, [editor, results, replacement, t]);

  const runGoTo = useCallback(() => {
    const request = parseGoTo(goToValue, goToKind);
    if (!request) return;
    const total = goToEditorTarget(editor, request);
    setMessage(
      total === 0
        ? t('document.goToNone', 'No {{target}} in this document', {
            target: request.target,
          })
        : t('document.goToCount', '{{count}} {{target}}(s) in this document', {
            count: total,
            target: request.target,
          }),
    );
  }, [editor, goToValue, goToKind, t]);

  const countLabel = useMemo(() => {
    if (!query) return '';
    if (!results.length) return t('document.noResults', 'No results');
    return t('document.findCount', '{{current}} of {{total}}', {
      current: current + 1,
      total: results.length,
    });
  }, [query, results.length, current, t]);

  return (
    <div className="shrink-0 border-b border-border bg-(--shell-background) px-2 py-1">
      <div className="flex flex-wrap items-center gap-1">
        <FindModeTab
          value="find"
          mode={mode}
          label={t('document.findTab', 'Find')}
          onModeChange={onModeChange}
        />
        <FindModeTab
          value="replace"
          mode={mode}
          label={t('document.replaceTab', 'Replace')}
          onModeChange={onModeChange}
        />
        <FindModeTab
          value="goto"
          mode={mode}
          label={t('document.goToTab', 'Go To')}
          onModeChange={onModeChange}
        />
        {mode === 'goto' ? (
          <>
            <select
              aria-label={t('document.goToWhat', 'Go to what')}
              className="h-7 rounded-md border border-border bg-background px-1 text-xs capitalize"
              value={goToKind}
              onChange={(event) => setGoToKind(event.target.value as GoToTarget)}
            >
              {GO_TO_TARGETS.map((target) => (
                <option key={target} value={target}>
                  {t(`document.goToTarget.${target}`, target)}
                </option>
              ))}
            </select>
            <Input
              ref={queryRef}
              value={goToValue}
              placeholder={t('document.goToPlaceholder', 'Number, +n, or name…')}
              className="h-7 max-w-48 text-xs"
              onChange={(event) => setGoToValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') runGoTo();
                if (event.key === 'Escape') close();
              }}
            />
            <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={runGoTo}>
              {t('document.goTo', 'Go')}
            </Button>
          </>
        ) : (
          <>
            <Input
              ref={queryRef}
              value={query}
              placeholder={t('document.findPlaceholderText', 'Find…')}
              className={`h-7 max-w-56 text-xs ${query && !results.length ? 'border-destructive' : ''}`}
              onChange={(event) => {
                setQuery(event.target.value);
                setMessage('');
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') jump(current + (event.shiftKey ? -1 : 1));
                if (event.key === 'Escape') close();
              }}
            />
            {mode === 'replace' ? (
              <Input
                value={replacement}
                placeholder={t('document.replacePlaceholder', 'Replace with…')}
                className="h-7 max-w-56 text-xs"
                onChange={(event) => setReplacement(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') replaceOne();
                  if (event.key === 'Escape') close();
                }}
              />
            ) : null}
            <span className="min-w-16 text-xs text-muted-foreground" aria-live="polite">
              {countLabel}
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="size-7 p-0"
              aria-label={t('document.findPrevious', 'Find previous')}
              disabled={!results.length}
              onClick={() => jump(current - 1)}
            >
              <ChevronUp className="size-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="size-7 p-0"
              aria-label={t('document.findNext', 'Find next')}
              disabled={!results.length}
              onClick={() => jump(current + 1)}
            >
              <HoverAnimatedIcon icon={ChevronDownIcon} className="size-4" />
            </Button>
            {mode === 'replace' ? (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs"
                  disabled={!results.length}
                  onClick={replaceOne}
                >
                  {t('document.replace', 'Replace')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs"
                  disabled={!results.length}
                  onClick={replaceAll}
                >
                  {t('document.replaceAll', 'Replace all')}
                </Button>
              </>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              aria-expanded={advanced}
              onClick={() => setAdvanced((value) => !value)}
            >
              {t('document.findAdvanced', 'Advanced')}
            </Button>
          </>
        )}
        {message ? <span className="text-xs text-muted-foreground">{message}</span> : null}
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          className="size-7 p-0"
          aria-label={t('document.close', 'Close')}
          onClick={close}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>
      {advanced && mode !== 'goto' ? (
        <AdvancedOptions
          options={options}
          optionLabels={optionLabels}
          onOptions={setOptions}
          formatFilter={formatFilter}
          onFormatFilter={setFormatFilter}
          onInsertSpecial={(code) => setQuery((previous) => previous + code)}
          customStyles={customStyles}
        />
      ) : null}
      {mode !== 'goto' && query && results.length ? (
        <FindResults results={results} current={current} onJump={jump} />
      ) : null}
    </div>
  );
}
