import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { type Editor, Extension } from '@tiptap/react';
import { ChevronDownIcon, XIcon } from 'lucide-animated';
import { ChevronUp } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DEFAULT_FIND_OPTIONS,
  type DocumentFindMatch,
  type DocumentFindOptions,
  expandReplacement,
  findDocumentMatches,
  GO_TO_TARGETS,
  type GoToRequest,
  type GoToTarget,
  matchSnippet,
  parseGoTo,
} from '@/lib/document/find-replace';
import { type DocumentStyle, headingStyleId, styleCatalogue } from '@/lib/document/styles';

/**
 * Word Find / Replace / Go To as one transient bar (the editor's
 * established content-UI pattern, not a panel toolbar): navigation
 * results with highlighted matches, the advanced options (case,
 * whole words, wildcards, sounds-like, word forms, prefix/suffix,
 * ignore punctuation/white-space, formatting + style filters,
 * special-character codes), replace with ^& / \1 expansion, and
 * Go To by page/section/line/bookmark/table/graphic/heading/…
 * Matching itself is the pure engine in lib/document/find-replace.
 */

export type DocumentFindMode = 'find' | 'replace' | 'goto';

interface HighlightRange {
  from: number;
  to: number;
  current: boolean;
}

const findHighlightKey = new PluginKey<HighlightRange[]>('documentFindHighlights');

/** View-only match highlighting; never stored in the document. */
export const FindHighlightExtension = Extension.create({
  name: 'findHighlights',
  addProseMirrorPlugins() {
    return [
      new Plugin<HighlightRange[]>({
        key: findHighlightKey,
        state: {
          init: () => [],
          apply: (tr, value) => {
            const meta = tr.getMeta(findHighlightKey) as HighlightRange[] | undefined;
            if (meta !== undefined) return meta;
            return tr.docChanged ? [] : value;
          },
        },
        props: {
          decorations: (state) => {
            const ranges = findHighlightKey.getState(state) ?? [];
            if (!ranges.length) return null;
            return DecorationSet.create(
              state.doc,
              ranges
                .filter((range) => range.to > range.from)
                .map((range) =>
                  Decoration.inline(range.from, range.to, {
                    class: range.current ? 'dockflow-doc-find-current' : 'dockflow-doc-find-match',
                  }),
                ),
            );
          },
        },
      }),
    ];
  },
});

function setHighlights(editor: Editor, ranges: HighlightRange[]) {
  editor.view.dispatch(editor.state.tr.setMeta(findHighlightKey, ranges));
}

export function clearFindHighlights(editor: Editor) {
  setHighlights(editor, []);
}

interface CharMeta {
  marks: Set<string>;
  styleIds: Set<string>;
}

interface CollectedText {
  text: string;
  /** Character index → document position. */
  posMap: number[];
  meta: CharMeta[];
}

/**
 * Flatten the document to searchable text: block boundaries become
 * paragraph marks (^p), hard breaks line breaks, and every character
 * remembers its marks + paragraph/character styles so the
 * formatting and style filters can test a match.
 */
function collectDocumentText(editor: Editor): CollectedText {
  let text = '';
  const posMap: number[] = [];
  const meta: CharMeta[] = [];
  const append = (value: string, pos: number, charMeta: CharMeta) => {
    for (let i = 0; i < value.length; i++) {
      text += value[i];
      posMap.push(pos + i);
      meta.push(charMeta);
    }
  };
  const emptyMeta = (): CharMeta => ({ marks: new Set(), styleIds: new Set() });
  const visit = (node: PMNode, pos: number, styleId: string | null) => {
    if (node.isText && node.text) {
      const marks = new Set(node.marks.map((mark) => mark.type.name));
      const styleIds = new Set<string>();
      if (styleId) styleIds.add(styleId);
      const characterStyle = node.marks.find((mark) => mark.type.name === 'characterStyle');
      if (characterStyle?.attrs?.styleId) styleIds.add(String(characterStyle.attrs.styleId));
      append(node.text, pos, { marks, styleIds });
      return;
    }
    if (node.type.name === 'hardBreak') {
      append('\n', pos, emptyMeta());
      return;
    }
    if (node.isBlock && text && !text.endsWith('\n')) {
      append('\n', pos, emptyMeta());
    }
    let childStyle = styleId;
    if (node.type.name === 'heading') {
      childStyle =
        typeof node.attrs?.styleId === 'string'
          ? node.attrs.styleId
          : headingStyleId(Number(node.attrs?.level ?? 1));
    } else if (node.type.name === 'paragraph') {
      childStyle = typeof node.attrs?.styleId === 'string' ? node.attrs.styleId : 'normal';
    }
    node.forEach((child, offset) => {
      visit(child, pos + 1 + offset, childStyle);
    });
  };
  editor.state.doc.forEach((child, offset) => {
    visit(child, offset, null);
  });
  return { text, posMap, meta };
}

export interface EditorFindMatch extends DocumentFindMatch {
  from: number;
  to: number;
  snippet: { before: string; found: string; after: string };
}

function matchPassesFormat(
  collected: CollectedText,
  match: DocumentFindMatch,
  formatFilter: string,
): boolean {
  if (!formatFilter) return true;
  const chars: CharMeta[] = [];
  for (let i = match.start; i < match.end; i++) {
    if (collected.text[i] === '\n') continue;
    const charMeta = collected.meta[i];
    if (charMeta) chars.push(charMeta);
  }
  if (!chars.length) return true;
  if (formatFilter.startsWith('style:')) {
    const styleId = formatFilter.slice('style:'.length);
    return chars.every((charMeta) => charMeta.styleIds.has(styleId));
  }
  return chars.every((charMeta) => charMeta.marks.has(formatFilter));
}

export function findEditorMatches(
  editor: Editor,
  query: string,
  options: DocumentFindOptions,
  formatFilter = '',
): EditorFindMatch[] {
  const collected = collectDocumentText(editor);
  return findDocumentMatches(collected.text, query, options)
    .filter((match) => matchPassesFormat(collected, match, formatFilter))
    .map((match) => {
      const from = collected.posMap[match.start] ?? 0;
      const to = match.end > match.start ? (collected.posMap[match.end - 1] ?? from) + 1 : from;
      return { ...match, from, to, snippet: matchSnippet(collected.text, match) };
    });
}

/** Replace matches back-to-front in one transaction, keeping marks. */
function replaceEditorMatches(
  editor: Editor,
  matches: EditorFindMatch[],
  replacement: string,
): number {
  if (!matches.length) return 0;
  let tr = editor.state.tr;
  for (const match of [...matches].reverse()) {
    const expanded = expandReplacement(replacement, match);
    const marks = tr.doc.resolve(Math.min(match.from, tr.doc.content.size)).marks();
    const nodes: PMNode[] = [];
    const parts = expanded.split('\n');
    parts.forEach((part, index) => {
      if (index > 0 && editor.state.schema.nodes.hardBreak) {
        nodes.push(editor.state.schema.nodes.hardBreak.create());
      }
      if (part) nodes.push(editor.state.schema.text(part, marks));
    });
    if (nodes.length) {
      tr = tr.replaceWith(match.from, match.to, nodes);
    } else if (match.to > match.from) {
      tr = tr.delete(match.from, match.to);
    }
  }
  editor.view.dispatch(tr);
  return matches.length;
}

interface GoToEntry {
  pos: number;
  label: string;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Node type → Go To kinds it counts as. Footnote/endnote/equation/
 * field entries light up as soon as those node kinds land. */
const NODE_GO_TO_TARGETS: Record<string, GoToTarget[]> = {
  heading: ['heading', 'line', 'bookmark'],
  paragraph: ['line'],
  codeBlock: ['line', 'object'],
  table: ['table', 'object'],
  image: ['graphic', 'object'],
  horizontalRule: ['object'],
  footnote: ['footnote'],
  endnote: ['endnote'],
  equation: ['equation'],
  field: ['field'],
};

function collectMarkGoToEntries(
  node: PMNode,
  pos: number,
  entries: Record<GoToTarget, GoToEntry[]>,
) {
  if (!node.isText) return;
  for (const mark of node.marks) {
    const href = mark.type.name === 'link' ? mark.attrs?.href : null;
    if (typeof href === 'string' && href.startsWith('#')) {
      entries.bookmark.push({ pos, label: href.slice(1) });
    }
    if (mark.type.name === 'comment') {
      entries.comment.push({ pos, label: node.textContent.slice(0, 60) });
    }
  }
}

function collectGoToEntries(editor: Editor): Record<GoToTarget, GoToEntry[]> {
  const entries = Object.fromEntries(
    GO_TO_TARGETS.map((target) => [target, [] as GoToEntry[]]),
  ) as Record<GoToTarget, GoToEntry[]>;
  entries.page.push({ pos: 1, label: '1' });
  entries.section.push({ pos: 1, label: '1' });
  editor.state.doc.descendants((node, pos) => {
    const name = node.type.name;
    const label = name === 'image' ? String(node.attrs?.alt ?? '') : node.textContent.slice(0, 60);
    if (node.attrs?.pageBreakBefore === true) {
      entries.page.push({ pos: pos + 1, label: String(entries.page.length + 1) });
    }
    if (name === 'heading' && Number(node.attrs?.level ?? 1) === 1 && pos > 0) {
      entries.section.push({ pos: pos + 1, label });
    }
    if (name === 'bookmark' && node.attrs?.name) {
      entries.bookmark.push({ pos, label: String(node.attrs.name) });
    }
    const leaf = name === 'image' || name === 'horizontalRule';
    for (const target of NODE_GO_TO_TARGETS[name] ?? []) {
      entries[target].push({
        pos: leaf ? pos : pos + 1,
        label: target === 'bookmark' ? slugify(label) : label,
      });
    }
    collectMarkGoToEntries(node, pos, entries);
    return true;
  });
  return entries;
}

/** Jump to a Go To target; returns how many of that kind exist. */
export function goToEditorTarget(editor: Editor, request: GoToRequest): number {
  const entries = collectGoToEntries(editor)[request.target];
  if (!entries.length) return 0;
  const cursor = editor.state.selection.from;
  let entry: GoToEntry | undefined;
  if (request.relative !== null) {
    const ahead = entries.filter((candidate) => candidate.pos > cursor);
    const behind = entries.filter((candidate) => candidate.pos < cursor);
    entry =
      request.relative >= 0
        ? (ahead[request.relative - 1] ?? entries[entries.length - 1])
        : (behind[behind.length + request.relative] ?? entries[0]);
  } else if (request.value === null) {
    entry = entries.find((candidate) => candidate.pos > cursor) ?? entries[0];
  } else if (/^\d+$/.test(request.value)) {
    entry = entries[Math.min(entries.length, Math.max(1, Number(request.value))) - 1];
  } else {
    const wanted = slugify(request.value);
    entry =
      entries.find((candidate) => slugify(candidate.label) === wanted) ??
      entries.find((candidate) => slugify(candidate.label).includes(wanted));
  }
  if (!entry) return entries.length;
  const pos = Math.max(0, Math.min(entry.pos, editor.state.doc.content.size));
  try {
    editor.chain().focus().setTextSelection(pos).scrollIntoView().run();
  } catch {
    editor.chain().focus().scrollIntoView().run();
  }
  return entries.length;
}

const OPTION_KEYS = [
  'matchCase',
  'wholeWords',
  'wildcards',
  'soundsLike',
  'allWordForms',
  'matchPrefix',
  'matchSuffix',
  'ignorePunctuation',
  'ignoreWhitespace',
] as const;

const SPECIAL_CODES: Array<[string, string]> = [
  ['^p', 'Paragraph mark'],
  ['^t', 'Tab character'],
  ['^l', 'Manual line break'],
  ['^#', 'Any digit'],
  ['^$', 'Any letter'],
  ['^?', 'Any character'],
  ['^w', 'White space'],
  ['^^', 'Caret character'],
];

interface AdvancedOptionsProps {
  options: DocumentFindOptions;
  optionLabels: Record<(typeof OPTION_KEYS)[number], string>;
  onOptions: (options: DocumentFindOptions) => void;
  formatFilter: string;
  onFormatFilter: (value: string) => void;
  onInsertSpecial: (code: string) => void;
  customStyles: DocumentStyle[];
}

function AdvancedOptions({
  options,
  optionLabels,
  onOptions,
  formatFilter,
  onFormatFilter,
  onInsertSpecial,
  customStyles,
}: AdvancedOptionsProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
      {OPTION_KEYS.map((key) => (
        <label key={key} className="flex cursor-pointer items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={options[key]}
            onChange={(event) => onOptions({ ...options, [key]: event.target.checked })}
          />
          {optionLabels[key]}
        </label>
      ))}
      <select
        aria-label={t('document.findFormat', 'Format')}
        className="h-7 rounded-md border border-border bg-background px-1 text-xs"
        value={formatFilter}
        onChange={(event) => onFormatFilter(event.target.value)}
      >
        <option value="">{t('document.findAnyFormat', 'Any formatting')}</option>
        <option value="bold">{t('document.bold', 'Bold')}</option>
        <option value="italic">{t('document.italic', 'Italic')}</option>
        <option value="underline">{t('document.underline', 'Underline')}</option>
        <option value="strike">{t('document.strikethrough', 'Strikethrough')}</option>
        <option value="highlight">{t('document.highlight', 'Highlight')}</option>
        <option value="link">{t('document.link', 'Link')}</option>
        <optgroup label={t('document.styles', 'Styles')}>
          {styleCatalogue(customStyles).map((style) => (
            <option key={style.id} value={`style:${style.id}`}>
              {style.name}
            </option>
          ))}
        </optgroup>
      </select>
      <select
        aria-label={t('document.findSpecial', 'Special')}
        className="h-7 rounded-md border border-border bg-background px-1 text-xs"
        value=""
        onChange={(event) => {
          if (event.target.value) onInsertSpecial(event.target.value);
        }}
      >
        <option value="">{t('document.findSpecial', 'Special')}</option>
        {SPECIAL_CODES.map(([code, label]) => (
          <option key={code} value={code}>
            {label} ({code})
          </option>
        ))}
      </select>
    </div>
  );
}

interface FindResultsProps {
  results: EditorFindMatch[];
  current: number;
  onJump: (index: number) => void;
}

function FindResults({ results, current, onJump }: FindResultsProps) {
  const { t } = useTranslation();
  return (
    <div
      className="max-h-36 overflow-y-auto py-1"
      role="listbox"
      aria-label={t('document.findResults', 'Find results')}
    >
      {results.slice(0, 200).map((match, index) => (
        <button
          key={`${match.from}-${match.to}-${match.text}`}
          type="button"
          role="option"
          aria-selected={index === current}
          className={`block w-full truncate rounded px-1 py-0.5 text-left text-xs ${
            index === current ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
          }`}
          onClick={() => onJump(index)}
        >
          <span className="text-muted-foreground">{match.snippet.before}</span>
          <mark className="bg-transparent font-semibold text-inherit underline">
            {match.snippet.found}
          </mark>
          <span className="text-muted-foreground">{match.snippet.after}</span>
        </button>
      ))}
      {results.length > 200 ? (
        <div className="px-1 text-xs text-muted-foreground">
          {t('document.findMoreResults', '…and {{count}} more', {
            count: results.length - 200,
          })}
        </div>
      ) : null}
    </div>
  );
}

function FindModeTab({
  value,
  mode,
  label,
  onModeChange,
}: {
  value: DocumentFindMode;
  mode: DocumentFindMode;
  label: string;
  onModeChange: (mode: DocumentFindMode) => void;
}) {
  return (
    <Button
      size="sm"
      variant={mode === value ? 'secondary' : 'ghost'}
      className="h-7 px-2 text-xs"
      aria-pressed={mode === value}
      onClick={() => onModeChange(value)}
    >
      {label}
    </Button>
  );
}

function buildOptionLabels(
  t: (key: string, fallback: string) => string,
): Record<(typeof OPTION_KEYS)[number], string> {
  return {
    matchCase: t('document.findMatchCase', 'Match case'),
    wholeWords: t('document.findWholeWords', 'Find whole words only'),
    wildcards: t('document.findWildcards', 'Use wildcards'),
    soundsLike: t('document.findSoundsLike', 'Sounds like (English)'),
    allWordForms: t('document.findAllWordForms', 'Find all word forms'),
    matchPrefix: t('document.findMatchPrefix', 'Match prefix'),
    matchSuffix: t('document.findMatchSuffix', 'Match suffix'),
    ignorePunctuation: t('document.findIgnorePunctuation', 'Ignore punctuation characters'),
    ignoreWhitespace: t('document.findIgnoreWhitespace', 'Ignore white-space characters'),
  };
}

interface Props {
  editor: Editor;
  mode: DocumentFindMode;
  onModeChange: (mode: DocumentFindMode) => void;
  onClose: () => void;
  customStyles: DocumentStyle[];
}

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

  // biome-ignore lint/correctness/useExhaustiveDependencies: refocus when the bar switches mode
  useEffect(() => {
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
              <ChevronUp size={16} />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="size-7 p-0"
              aria-label={t('document.findNext', 'Find next')}
              disabled={!results.length}
              onClick={() => jump(current + 1)}
            >
              <HoverAnimatedIcon icon={ChevronDownIcon} size={16} />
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
          <HoverAnimatedIcon icon={XIcon} size={16} />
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
