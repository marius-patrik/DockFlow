import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { adjacentBrowseTarget } from '../../functions/adjacent-browse-target';
import { browseTargets } from '../../functions/browse-targets';
import { immersiveTransform } from '../../functions/immersive-transform';
import { navigationSearch } from '../../functions/navigation-search';
import { outlineEntries } from '../../functions/outline-entries';
import { outlineLevelAfter } from '../../functions/outline-level-after';
import { outlineMoveTarget } from '../../functions/outline-move-target';
import { pageEstimates } from '../../functions/page-estimates';
import {
  BROWSE_KINDS,
  NAV_TABS,
  STATUS_ITEMS,
  VIEW_MODES,
  type ViewSettings,
  ZOOM_FIT_MODES,
} from '../../functions/view';
import { visibleOutline } from '../../functions/visible-outline';
import { zoomFitPercent } from '../../functions/zoom-fit-percent';
import { HoverAnimatedIcon } from '../pdf/animated-icon';

export const VIEW_SETTINGS_KEY = 'dockflow-document-view';

function blockPositions(editor: Editor): number[] {
  const positions: number[] = [];
  editor.state.doc.forEach((_node, offset) => {
    positions.push(offset);
  });
  return positions;
}

export function jumpToBlock(editor: Editor, index: number) {
  const pos = blockPositions(editor)[index];
  if (pos === undefined) return;
  editor
    .chain()
    .focus()
    .setTextSelection(Math.min(pos + 1, editor.state.doc.content.size))
    .scrollIntoView()
    .run();
}

/**
 * View bar (Word §10): modes, show toggles, grid, navigation pane,
 * outline tools, zoom fit, immersive options, split, status items,
 * browse-object selector.
 */
export function DocumentViewBar({
  editor,
  settings,
  onSettings,
  zoom,
  onZoom,
  onClose,
}: {
  editor: Editor;
  settings: ViewSettings;
  onSettings: (settings: ViewSettings) => void;
  zoom: number;
  onZoom: (zoom: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const [version, setVersion] = useState(0);
  const docJson = useMemo(() => (version >= 0 ? editor.getJSON() : {}), [editor, version]);
  const entries = useMemo(() => outlineEntries(docJson), [docJson]);
  const nav = useMemo(() => navigationSearch(entries, query), [entries, query]);
  const pages = useMemo(() => pageEstimates(entries), [entries]);
  const set = (patch: Partial<ViewSettings>) => onSettings({ ...settings, ...patch });
  const setImmersive = (patch: Partial<ViewSettings['immersive']>) =>
    set({ immersive: { ...settings.immersive, ...patch } });

  const applyZoomFit = (mode: ViewSettings['zoomFit']) => {
    set({ zoomFit: mode });
    const page = editor.view.dom.closest('.dockflow-doc-page') as HTMLElement | null;
    const viewport = page?.parentElement;
    onZoom(
      zoomFitPercent({
        mode,
        viewportWidth: (viewport?.clientWidth ?? 900) - 48,
        viewportHeight: (viewport?.clientHeight ?? 700) - 48,
        pageWidth: 794,
        pageHeight: 1123,
        textWidth: 620,
        manyPages: settings.manyPages,
        percent: zoom,
      }),
    );
  };

  const setBlockLevel = (index: number, delta: -1 | 1) => {
    const entry = entries[index];
    if (!entry) return;
    const level = outlineLevelAfter(entry.level, delta);
    const json = editor.getJSON() as { content?: Array<Record<string, unknown>> };
    const block = json.content?.[index];
    if (!block) return;
    if (level === 0) {
      block.type = 'paragraph';
      block.attrs = { ...(block.attrs as object), outlineLevel: null };
    } else {
      block.type = 'heading';
      block.attrs = { ...(block.attrs as object), level };
    }
    editor.commands.setContent(json as never);
    setVersion((v) => v + 1);
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    const target = outlineMoveTarget(entries, index, direction);
    if (!target) return;
    const json = editor.getJSON() as { content?: unknown[] };
    const content = [...(json.content ?? [])];
    const slice = content.splice(target.from, target.to - target.from);
    content.splice(target.insertAt, 0, ...slice);
    editor.commands.setContent({ ...json, content } as never);
    setVersion((v) => v + 1);
  };

  const browse = (direction: -1 | 1) => {
    const targets = browseTargets(docJson, settings.browseKind);
    const positions = blockPositions(editor);
    const current = positions.findIndex((pos) => pos > editor.state.selection.from) - 1;
    const target = adjacentBrowseTarget(targets, Math.max(0, current), direction);
    if (target !== null) jumpToBlock(editor, target);
  };

  const readAloud = () => {
    const text = entries
      .map((e) => e.text)
      .join('. ')
      .slice(0, 4000);
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    }
  };

  const toggle = (label: string, value: boolean, onChange: (v: boolean) => void) => (
    <label className="flex items-center gap-1 text-xs">
      <Checkbox checked={value} onCheckedChange={(e) => onChange(e)} />
      {label}
    </label>
  );

  const navList =
    settings.navTab === 'pages'
      ? pages.map((p) => ({
          key: `page-${p.page}`,
          label: `${t('document.viewPage', 'Page')} ${p.page}${p.heading ? ` — ${p.heading}` : ''}`,
          index: p.startIndex,
          level: 1,
        }))
      : (settings.navTab === 'results' ? nav.results : nav.headings)
          .filter((e) => e.level === 0 || e.level <= settings.navHeadingLevels)
          .map((e) => ({
            key: `block-${e.index}`,
            label: e.firstLine || '¶',
            index: e.index,
            level: Math.max(1, e.level),
          }));

  return (
    <div className="flex max-h-72 shrink-0 flex-col gap-2 overflow-auto border-b border-border bg-(--shell-background) px-2 py-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs font-medium">{t('document.view', 'View')}</span>
        {VIEW_MODES.map((mode) => (
          <Button
            key={mode}
            size="sm"
            variant={settings.mode === mode ? 'secondary' : 'ghost'}
            className="h-6 px-1.5 text-xs capitalize"
            onClick={() => set({ mode })}
          >
            {t(`document.viewMode.${mode}`, mode)}
          </Button>
        ))}
        {toggle(t('document.viewPageDark', 'Page dark mode'), settings.pageDark, (v) =>
          set({ pageDark: v }),
        )}
        {toggle(t('document.viewFocusEdit', 'Edit in read mode'), settings.editInReadMode, (v) =>
          set({ editInReadMode: v }),
        )}
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          className="size-7 p-0"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {toggle(t('document.viewRulers', 'Rulers'), settings.rulers, (v) => set({ rulers: v }))}
        {toggle(t('document.viewVerticalRuler', 'Vertical ruler'), settings.verticalRuler, (v) =>
          set({ verticalRuler: v }),
        )}
        {toggle(t('document.viewGridlines', 'Gridlines'), settings.gridlines, (v) =>
          set({ gridlines: v }),
        )}
        <span className="flex items-center gap-1 text-xs">
          {t('document.viewGridSpacing', 'Grid cm')}
          <NumericInput
            aria-label={t('document.viewGridSpacing', 'Grid cm')}
            min={0.1}
            max={5}
            step={0.1}
            unit="cm"
            value={settings.grid.spacingCm}
            className="h-6 w-16 text-xs"
            onChange={(spacingCm) => set({ grid: { ...settings.grid, spacingCm } })}
          />
        </span>
        {toggle(t('document.viewGridSnap', 'Snap to grid'), settings.grid.snap, (v) =>
          set({ grid: { ...settings.grid, snap: v } }),
        )}
        {toggle(t('document.viewNavigation', 'Navigation pane'), settings.navigationPane, (v) =>
          set({ navigationPane: v }),
        )}
        {toggle(t('document.viewSplit', 'Split window'), settings.split, (v) => set({ split: v }))}
        {toggle(t('document.viewSyncScroll', 'Synchronous scrolling'), settings.syncScroll, (v) =>
          set({ syncScroll: v }),
        )}
        {toggle(t('document.viewDraftFont', 'Draft font'), settings.draftFont, (v) =>
          set({ draftFont: v }),
        )}
        <span className="flex items-center gap-1 text-xs">
          {t('document.viewReadColumns', 'Read columns')}
          <ChoiceSelect
            aria-label={t('document.viewReadColumns')}
            value={settings.readColumns}
            className="h-6 rounded border border-border bg-transparent text-xs"
            onValueChange={(e) => set({ readColumns: Number(e) === 1 ? 1 : 2 })}
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
          </ChoiceSelect>
        </span>
        <span className="flex items-center gap-1 text-xs">
          {t('document.viewTextSize', 'Text size %')}
          <NumericInput
            aria-label={t('document.viewTextSize', 'Text size %')}
            min={50}
            max={300}
            step={10}
            unit="%"
            value={settings.readTextSize}
            className="h-6 w-16 text-xs"
            onChange={(readTextSize) => set({ readTextSize })}
          />
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs text-muted-foreground">{t('document.zoom', 'Zoom')}</span>
        {ZOOM_FIT_MODES.map((mode) => (
          <Button
            key={mode}
            size="sm"
            variant={settings.zoomFit === mode ? 'secondary' : 'ghost'}
            className="h-6 px-1.5 text-xs"
            onClick={() => applyZoomFit(mode)}
          >
            {t(`document.zoomFit.${mode}`, mode)}
          </Button>
        ))}
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-1.5 text-xs"
          onClick={() => onZoom(100)}
        >
          100%
        </Button>
        <span className="flex items-center gap-1 text-xs">
          {t('document.viewManyPages', 'Pages')}
          <NumericInput
            aria-label={t('document.viewManyPages', 'Pages')}
            min={2}
            max={16}
            step={1}
            value={settings.manyPages}
            className="h-6 w-14 text-xs"
            onChange={(manyPages) => set({ manyPages })}
          />
        </span>
        <span className="text-xs text-muted-foreground">
          {t('document.viewCtrlWheel', 'Ctrl+wheel / pinch zooms')}
        </span>
      </div>

      {settings.mode === 'immersive' ? (
        <div className="flex flex-wrap items-center gap-3">
          <ChoiceSelect
            aria-label={t('document.immersiveColumn', 'Column width')}
            value={settings.immersive.columnWidth}
            className="h-6 rounded border border-border bg-transparent text-xs"
            onValueChange={(e) =>
              setImmersive({
                columnWidth: e as ViewSettings['immersive']['columnWidth'],
              })
            }
          >
            {['narrow', 'moderate', 'wide'].map((v) => (
              <option key={v} value={v}>
                {t(`document.immersiveWidth.${v}`, v)}
              </option>
            ))}
          </ChoiceSelect>
          <ChoiceSelect
            aria-label={t('document.immersiveColour', 'Page colour')}
            value={settings.immersive.pageColour}
            className="h-6 rounded border border-border bg-transparent text-xs"
            onValueChange={(e) =>
              setImmersive({
                pageColour: e as ViewSettings['immersive']['pageColour'],
              })
            }
          >
            {['default', 'sepia', 'dark', 'contrast'].map((v) => (
              <option key={v} value={v}>
                {t(`document.immersiveColourOption.${v}`, v)}
              </option>
            ))}
          </ChoiceSelect>
          <ChoiceSelect
            aria-label={t('document.immersiveLineFocus', 'Line focus')}
            value={settings.immersive.lineFocus}
            className="h-6 rounded border border-border bg-transparent text-xs"
            onValueChange={(e) => setImmersive({ lineFocus: Number(e) as 0 | 1 | 3 | 5 })}
          >
            {[0, 1, 3, 5].map((v) => (
              <option key={v} value={v}>
                {v === 0
                  ? t('document.immersiveLineFocusOff', 'Line focus off')
                  : `${v} ${t('document.lines', 'lines')}`}
              </option>
            ))}
          </ChoiceSelect>
          <ChoiceSelect
            aria-label={t('document.immersiveSpacing', 'Text spacing')}
            value={settings.immersive.textSpacing}
            className="h-6 rounded border border-border bg-transparent text-xs"
            onValueChange={(e) =>
              setImmersive({
                textSpacing: e as ViewSettings['immersive']['textSpacing'],
              })
            }
          >
            {['normal', 'loose', 'very-loose'].map((v) => (
              <option key={v} value={v}>
                {t(`document.immersiveSpacingOption.${v}`, v)}
              </option>
            ))}
          </ChoiceSelect>
          {toggle(
            t('document.immersiveSyllables', 'Syllables'),
            settings.immersive.syllables,
            (v) => setImmersive({ syllables: v }),
          )}
          {toggle(
            t('document.immersivePos', 'Parts of speech'),
            settings.immersive.partsOfSpeech,
            (v) => setImmersive({ partsOfSpeech: v }),
          )}
          {toggle(
            t('document.immersivePicture', 'Picture dictionary'),
            settings.immersive.pictureDictionary,
            (v) => setImmersive({ pictureDictionary: v }),
          )}
          <Button size="sm" variant="ghost" className="h-6 px-1.5 text-xs" onClick={readAloud}>
            {t('document.immersiveReadAloud', 'Read aloud')}
          </Button>
          <span className="text-xs text-muted-foreground">
            {immersiveTransform(entries[0]?.text ?? '', settings.immersive)
              .words.slice(0, 6)
              .map((w) => w.syllables.join('·'))
              .join(' ')}
          </span>
        </div>
      ) : null}

      {settings.mode === 'outline' ? (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            {toggle(
              t('document.outlineFormatting', 'Show formatting'),
              settings.outlineShowFormatting,
              (v) => set({ outlineShowFormatting: v }),
            )}
            {toggle(
              t('document.outlineFirstLine', 'First line only'),
              settings.outlineFirstLineOnly,
              (v) => set({ outlineFirstLineOnly: v }),
            )}
            <span className="flex items-center gap-1 text-xs">
              {t('document.outlineLevels', 'Show levels')}
              <NumericInput
                aria-label={t('document.outlineLevels', 'Show levels')}
                min={1}
                max={9}
                step={1}
                value={settings.outlineShowLevels}
                className="h-6 w-14 text-xs"
                onChange={(outlineShowLevels) => set({ outlineShowLevels })}
              />
            </span>
          </div>
          <div className="max-h-28 overflow-auto">
            {visibleOutline(entries, settings.outlineShowLevels, collapsed).map((entry) => (
              <div
                key={entry.index}
                className="flex items-center gap-1 text-xs"
                style={{ paddingInlineStart: `${Math.max(0, entry.level - 1) * 14}px` }}
              >
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="truncate text-start hover:underline"
                  onClick={() => jumpToBlock(editor, entry.index)}
                >
                  {entry.level ? `H${entry.level} ` : ''}
                  {settings.outlineFirstLineOnly ? entry.firstLine : entry.text || '¶'}
                </Button>
                <span className="flex-1" />
                {(['promote', 'demote', 'up', 'down', 'collapse'] as const).map((op) => (
                  <Button
                    key={op}
                    size="sm"
                    variant="ghost"
                    className="h-5 px-1 text-mini"
                    onClick={() => {
                      if (op === 'promote') setBlockLevel(entry.index, -1);
                      else if (op === 'demote') setBlockLevel(entry.index, 1);
                      else if (op === 'up') moveBlock(entry.index, -1);
                      else if (op === 'down') moveBlock(entry.index, 1);
                      else
                        setCollapsed((prev) => {
                          const next = new Set(prev);
                          if (next.has(entry.index)) next.delete(entry.index);
                          else next.add(entry.index);
                          return next;
                        });
                    }}
                  >
                    {t(`document.outlineOp.${op}`, op)}
                  </Button>
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {settings.navigationPane ? (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1">
            {NAV_TABS.map((tab) => (
              <Button
                key={tab}
                size="sm"
                variant={settings.navTab === tab ? 'secondary' : 'ghost'}
                className="h-6 px-1.5 text-xs capitalize"
                onClick={() => set({ navTab: tab })}
              >
                {t(`document.navTab.${tab}`, tab)}
              </Button>
            ))}
            <Input
              value={query}
              placeholder={t('document.navSearch', 'Search navigation…')}
              aria-label={t('document.navSearch', 'Search navigation…')}
              className="h-6 w-48 text-xs"
              onChange={(e) => setQuery(e.target.value)}
            />
            <span className="flex items-center gap-1 text-xs">
              {t('document.navLevels', 'Heading levels')}
              <NumericInput
                aria-label={t('document.navLevels', 'Heading levels')}
                min={1}
                max={9}
                step={1}
                value={settings.navHeadingLevels}
                className="h-6 w-14 text-xs"
                onChange={(navHeadingLevels) => set({ navHeadingLevels })}
              />
            </span>
          </div>
          <div className="max-h-28 overflow-auto">
            {navList.map((item) => (
              <Button
                variant="row"
                size="sm"
                key={item.key}
                type="button"
                className="block w-full truncate text-start text-xs hover:underline"
                style={{ paddingInlineStart: `${(item.level - 1) * 14}px` }}
                onClick={() => jumpToBlock(editor, item.index)}
              >
                {item.label}
              </Button>
            ))}
            {!navList.length ? (
              <span className="text-xs text-muted-foreground">
                {t('document.navEmpty', 'No headings or results')}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs text-muted-foreground">
          {t('document.statusBarItems', 'Status bar')}
        </span>
        {STATUS_ITEMS.map((item) =>
          toggle(t(`document.statusItem.${item}`, item), settings.statusItems.includes(item), (v) =>
            set({
              statusItems: v
                ? [...settings.statusItems, item]
                : settings.statusItems.filter((i) => i !== item),
            }),
          ),
        )}
        <span className="flex items-center gap-1 text-xs">
          {t('document.browseObject', 'Browse')}
          <ChoiceSelect
            aria-label={t('document.browseObject')}
            value={settings.browseKind}
            className="h-6 rounded border border-border bg-transparent text-xs"
            onValueChange={(e) => set({ browseKind: e as ViewSettings['browseKind'] })}
          >
            {BROWSE_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`document.browseKind.${kind}`, kind)}
              </option>
            ))}
          </ChoiceSelect>
        </span>
        <Button size="sm" variant="ghost" className="h-6 px-1.5 text-xs" onClick={() => browse(-1)}>
          {t('document.browsePrevious', 'Previous')}
        </Button>
        <Button size="sm" variant="ghost" className="h-6 px-1.5 text-xs" onClick={() => browse(1)}>
          {t('document.browseNext', 'Next')}
        </Button>
      </div>
    </div>
  );
}
