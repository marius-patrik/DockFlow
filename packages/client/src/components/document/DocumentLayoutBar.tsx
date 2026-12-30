import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DocumentArrangeBar } from '@/components/document/DocumentArrangeBar';
import { NumericInput } from '@/components/numeric-input';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { collectSections } from '@/lib/document/collect-sections';
import { deleteSectionBreak } from '@/lib/document/delete-section-break';
import { hyphenationCandidates } from '@/lib/document/hyphenation-candidates';
import { COLUMN_PRESETS, type ColumnPresetId } from '@/lib/document/layout';
import { normalizeColumns } from '@/lib/document/normalize-columns';
import { normalizeHyphenation } from '@/lib/document/normalize-hyphenation';
import { normalizeLineNumbers } from '@/lib/document/normalize-line-numbers';
import { patchSectionProperties } from '@/lib/document/patch-section-properties';
import { resolveLayout } from '@/lib/document/resolve-layout';
import { SECTION_START_TYPES } from '@/lib/document/sections';
import { setLinkToPrevious } from '@/lib/document/set-link-to-previous';
import { setSectionStartType } from '@/lib/document/set-section-start-type';
import type { PageSetup, SectionStartType } from '@/lib/document-types';

/**
 * Transient Layout bar (.agents/notes/requirements/document-layout.md): Page Setup
 * (margins/paper/layout tabs), Columns, Breaks, Line Numbers,
 * Hyphenation and Layout-tab paragraph numeric controls. One section
 * per document, so apply-to resolves whole-document (stated in UI).
 */

export type LayoutTab =
  'page-setup' | 'columns' | 'breaks' | 'line-numbers' | 'hyphenation' | 'paragraph' | 'arrange';

export function DocumentLayoutBar({
  editor,
  pageSetup,
  initialTab,
  onPageSetup,
  onClose,
}: {
  editor: Editor;
  pageSetup: PageSetup;
  initialTab: LayoutTab;
  onPageSetup: (setup: PageSetup) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<LayoutTab>(initialTab);
  const [setupTab, setSetupTab] = useState<'margins' | 'paper' | 'layout'>('margins');
  const layout = resolveLayout(pageSetup);
  const columns = normalizeColumns(pageSetup.columns);
  const lineNumbers = normalizeLineNumbers(pageSetup.lineNumbers);
  const hyphenation = normalizeHyphenation(pageSetup.hyphenation);
  const [candidates, setCandidates] = useState<Array<{ word: string; breaks: number[] }> | null>(
    null,
  );

  const patch = (next: Partial<PageSetup>) => onPageSetup({ ...pageSetup, ...next });

  const numberField = (
    id: string,
    label: string,
    value: number,
    onChange: (value: number) => void,
    bounds: { min?: number; max?: number; step?: number } = {},
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <NumericInput
        id={id}
        min={bounds.min ?? 0}
        max={bounds.max ?? 100}
        step={bounds.step ?? 0.01}
        className="h-7 w-16 text-xs"
        value={value}
        onChange={onChange}
      />
    </label>
  );

  const selectField = (
    id: string,
    label: string,
    value: string,
    options: Array<[string, string]>,
    onChange: (value: string) => void,
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <select
        id={id}
        className="h-7 rounded-md border bg-background px-1 text-xs text-foreground"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );

  const toggle = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="flex items-center gap-1 text-xs text-muted-foreground">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );

  const tabButton = (id: LayoutTab, label: string) => (
    <Button
      key={id}
      size="sm"
      variant={tab === id ? 'secondary' : 'ghost'}
      className="h-6 px-2 text-xs"
      aria-pressed={tab === id}
      onClick={() => setTab(id)}
    >
      {label}
    </Button>
  );

  const paragraphType = editor.isActive('heading') ? 'heading' : 'paragraph';
  const attrs = editor.getAttributes(paragraphType) as Record<string, unknown>;
  const attrNumber = (name: string) =>
    typeof attrs[name] === 'number' ? (attrs[name] as number) : 0;
  const setAttr = (name: string, value: number | boolean | null) =>
    editor
      .chain()
      .focus()
      .updateAttributes(paragraphType, { [name]: value })
      .run();

  const insertBreak = (kind: 'page' | 'column' | 'wrap') => {
    if (kind === 'wrap') {
      editor.chain().focus().setHardBreak().run();
      return;
    }
    editor
      .chain()
      .focus()
      .splitBlock()
      .updateAttributes(paragraphType, {
        [kind === 'page' ? 'pageBreakBefore' : 'columnBreakBefore']: true,
      })
      .run();
  };

  // Sections (§12): break insert + per-section start/link/numbering.
  const [sectionRevision, setSectionRevision] = useState(0);
  const sections = sectionRevision >= 0 ? collectSections(editor.getJSON(), pageSetup) : [];
  const applyDoc = (doc: unknown) => {
    editor.commands.setContent(doc as never);
    setSectionRevision((value) => value + 1);
  };
  const insertSectionBreak = (startType: SectionStartType) => {
    editor
      .chain()
      .focus()
      .insertContent([
        {
          type: 'sectionBreak',
          attrs: {
            startType,
            properties: {
              paper: pageSetup.paper,
              orientation: pageSetup.orientation,
              marginCm: pageSetup.marginCm,
              columns: pageSetup.columns,
              lineNumbers: pageSetup.lineNumbers,
              headerFooter: pageSetup.headerFooter,
              headerDistanceCm: pageSetup.headerDistanceCm,
              footerDistanceCm: pageSetup.footerDistanceCm,
            },
          },
        },
        { type: 'paragraph' },
      ])
      .run();
    setSectionRevision((value) => value + 1);
  };
  const patchNumbering = (sectionIndex: number, startAt: number | null) => {
    const section = sections[sectionIndex];
    if (!section) return;
    const config = {
      ...section.effectiveHeaderFooter,
      pageNumber: { ...section.effectiveHeaderFooter.pageNumber, startAt },
    };
    if (section.breakBlock !== null) {
      applyDoc(patchSectionProperties(editor.getJSON(), sectionIndex, { headerFooter: config }));
    } else {
      patch({ headerFooter: config });
      setSectionRevision((value) => value + 1);
    }
  };

  const acceptHyphenation = (word: string, breaks: number[]) => {
    let hyphenated = '';
    let last = 0;
    for (const at of breaks) {
      hyphenated += `${word.slice(last, at)}\u00ad`;
      last = at;
    }
    hyphenated += word.slice(last);
    const { state, view } = editor;
    const tr = state.tr;
    const replacements: Array<{ from: number; to: number }> = [];
    state.doc.descendants((node, pos) => {
      if (!node.isText || !node.text) return;
      let index = node.text.indexOf(word);
      while (index !== -1) {
        replacements.push({ from: pos + index, to: pos + index + word.length });
        index = node.text.indexOf(word, index + word.length);
      }
    });
    for (const replacement of replacements.reverse()) {
      tr.insertText(hyphenated, replacement.from, replacement.to);
    }
    view.dispatch(tr);
    setCandidates((current) => current?.filter((entry) => entry.word !== word) ?? null);
  };

  return (
    <div className="border-b px-3 py-2" data-testid="document-layout-bar">
      <div className="flex flex-wrap items-center gap-1">
        {tabButton('page-setup', t('document.layoutPageSetup', 'Page Setup'))}
        {tabButton('columns', t('document.layoutColumns', 'Columns'))}
        {tabButton('breaks', t('document.layoutBreaks', 'Breaks'))}
        {tabButton('line-numbers', t('document.layoutLineNumbers', 'Line Numbers'))}
        {tabButton('hyphenation', t('document.layoutHyphenation', 'Hyphenation'))}
        {tabButton('paragraph', t('document.layoutParagraph', 'Paragraph'))}
        {tabButton('arrange', t('document.arrange', 'Arrange'))}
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

      {tab === 'arrange' ? <DocumentArrangeBar editor={editor} pageSetup={pageSetup} /> : null}
      {tab === 'page-setup' ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {(['margins', 'paper', 'layout'] as const).map((id) => (
            <Button
              key={id}
              size="sm"
              variant={setupTab === id ? 'secondary' : 'ghost'}
              className="h-6 px-2 text-xs capitalize"
              aria-pressed={setupTab === id}
              onClick={() => setSetupTab(id)}
            >
              {t(`document.layoutSetupTab.${id}`, id)}
            </Button>
          ))}
          {setupTab === 'margins' ? (
            <>
              {numberField(
                'layout-margin',
                t('document.layoutMarginAll', 'Margins (cm)'),
                pageSetup.marginCm,
                (value) => patch({ marginCm: value }),
                { max: 10 },
              )}
              {numberField(
                'layout-gutter',
                t('document.layoutGutter', 'Gutter (cm)'),
                layout.gutterCm,
                (value) => patch({ gutterCm: value }),
                { max: 5 },
              )}
              {selectField(
                'layout-gutter-position',
                t('document.layoutGutterPosition', 'Gutter position'),
                layout.gutterPosition,
                [
                  ['left', t('document.layoutLeft', 'Left')],
                  ['top', t('document.layoutTop', 'Top')],
                ],
                (value) => patch({ gutterPosition: value as 'left' | 'top' }),
              )}
            </>
          ) : null}
          {setupTab === 'paper' ? (
            <>
              {selectField(
                'layout-orientation',
                t('document.layoutOrientation', 'Orientation'),
                layout.orientation,
                [
                  ['portrait', t('document.layoutPortrait', 'Portrait')],
                  ['landscape', t('document.layoutLandscape', 'Landscape')],
                ],
                (value) => patch({ orientation: value as 'portrait' | 'landscape' }),
              )}
              {toggle(
                t('document.layoutCustomPaper', 'Custom paper size'),
                layout.customPaper,
                (checked) =>
                  patch({
                    customPaperCm: checked
                      ? { widthCm: layout.widthCm, heightCm: layout.heightCm }
                      : null,
                  }),
              )}
              {layout.customPaper ? (
                <>
                  {numberField(
                    'layout-paper-width',
                    t('document.layoutWidthCm', 'Width (cm)'),
                    pageSetup.customPaperCm?.widthCm ?? layout.widthCm,
                    (value) =>
                      patch({
                        customPaperCm: {
                          widthCm: value,
                          heightCm: pageSetup.customPaperCm?.heightCm ?? layout.heightCm,
                        },
                      }),
                    { min: 5, max: 100 },
                  )}
                  {numberField(
                    'layout-paper-height',
                    t('document.layoutHeightCm', 'Height (cm)'),
                    pageSetup.customPaperCm?.heightCm ?? layout.heightCm,
                    (value) =>
                      patch({
                        customPaperCm: {
                          widthCm: pageSetup.customPaperCm?.widthCm ?? layout.widthCm,
                          heightCm: value,
                        },
                      }),
                    { min: 5, max: 100 },
                  )}
                </>
              ) : null}
              <span className="text-xs text-muted-foreground">
                {layout.widthCm} × {layout.heightCm} cm
              </span>
            </>
          ) : null}
          {setupTab === 'layout' ? (
            <>
              {selectField(
                'layout-vertical-align',
                t('document.layoutVerticalAlign', 'Vertical alignment'),
                layout.verticalAlign,
                [
                  ['top', t('document.layoutTop', 'Top')],
                  ['center', t('document.layoutCenter', 'Center')],
                  ['justified', t('document.layoutJustified', 'Justified')],
                  ['bottom', t('document.layoutBottom', 'Bottom')],
                ],
                (value) => patch({ verticalAlign: value as PageSetup['verticalAlign'] }),
              )}
              {numberField(
                'layout-header-distance',
                t('document.layoutHeaderDistance', 'Header distance (cm)'),
                layout.headerDistanceCm,
                (value) => patch({ headerDistanceCm: value }),
                { max: 10 },
              )}
              {numberField(
                'layout-footer-distance',
                t('document.layoutFooterDistance', 'Footer distance (cm)'),
                layout.footerDistanceCm,
                (value) => patch({ footerDistanceCm: value }),
                { max: 10 },
              )}
              <span className="text-xs text-muted-foreground">
                {t('document.layoutApplyWhole', 'Applies to the whole document (one section).')}
              </span>
            </>
          ) : null}
        </div>
      ) : null}

      {tab === 'columns' ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {(Object.keys(COLUMN_PRESETS) as ColumnPresetId[]).map((id) => (
            <Button
              key={id}
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-xs"
              onClick={() => patch({ columns: { ...COLUMN_PRESETS[id].columns } })}
            >
              {t(`document.layoutColumnPreset.${id}`, COLUMN_PRESETS[id].label)}
            </Button>
          ))}
          {numberField(
            'layout-column-count',
            t('document.layoutColumnCount', 'Number of columns'),
            columns.count,
            (value) => patch({ columns: { ...columns, count: Math.round(value) } }),
            { min: 1, max: 12, step: 1 },
          )}
          {numberField(
            'layout-column-spacing',
            t('document.layoutColumnSpacing', 'Spacing (cm)'),
            columns.spacingCm,
            (value) => patch({ columns: { ...columns, spacingCm: value } }),
            { max: 5 },
          )}
          {toggle(t('document.layoutEqualWidth', 'Equal column width'), columns.equalWidth, (v) =>
            patch({ columns: { ...columns, equalWidth: v } }),
          )}
          {toggle(t('document.layoutLineBetween', 'Line between'), columns.lineBetween, (v) =>
            patch({ columns: { ...columns, lineBetween: v } }),
          )}
          {!columns.equalWidth
            ? layout.columnWidthsCm.map((width, index) =>
                numberField(
                  `layout-column-width-${index}`,
                  `${t('document.layoutColumn', 'Column')} ${index + 1} (cm)`,
                  columns.widthsCm[index] ?? width,
                  (value) => {
                    const widthsCm = [...layout.columnWidthsCm];
                    widthsCm[index] = value;
                    patch({ columns: { ...columns, widthsCm } });
                  },
                  { min: 1, max: 30 },
                ),
              )
            : null}
        </div>
      ) : null}

      {tab === 'breaks' ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            onClick={() => insertBreak('page')}
          >
            {t('document.pageBreak', 'Page break')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            onClick={() => insertBreak('column')}
          >
            {t('document.layoutColumnBreak', 'Column break')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            onClick={() => insertBreak('wrap')}
          >
            {t('document.layoutWrapBreak', 'Text wrapping break')}
          </Button>
          {SECTION_START_TYPES.map((startType) => (
            <Button
              key={startType}
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-xs"
              onClick={() => insertSectionBreak(startType)}
            >
              {t(`document.sectionBreak.${startType}`, `Section break (${startType})`)}
            </Button>
          ))}
          <div className="flex w-full flex-col gap-1">
            {sections.map((section) => (
              <div
                key={section.index}
                className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
              >
                <span>
                  {t('document.sectionLabel', 'Section')} {section.index + 1}
                </span>
                {section.index > 0
                  ? selectField(
                      `section-start-${section.index}`,
                      t('document.sectionStart', 'Starts'),
                      section.startType,
                      SECTION_START_TYPES.map((startType) => [
                        startType,
                        t(`document.sectionStartType.${startType}`, startType),
                      ]),
                      (value) =>
                        applyDoc(
                          setSectionStartType(
                            editor.getJSON(),
                            section.index - 1,
                            value as SectionStartType,
                          ),
                        ),
                    )
                  : null}
                {section.index > 0
                  ? toggle(
                      t('document.sectionLinkPrevious', 'Link header/footer to previous'),
                      section.linkedToPrevious,
                      (value) => {
                        if (section.breakBlock !== null) {
                          applyDoc(
                            setLinkToPrevious(
                              editor.getJSON(),
                              pageSetup,
                              section.index - 1,
                              value,
                            ),
                          );
                        } else {
                          const inherited = sections[section.index - 1]?.effectiveHeaderFooter;
                          patch({
                            headerFooter: value
                              ? { ...section.effectiveHeaderFooter, linkToPrevious: true }
                              : {
                                  ...(inherited ?? section.effectiveHeaderFooter),
                                  linkToPrevious: false,
                                },
                          });
                          setSectionRevision((revision) => revision + 1);
                        }
                      },
                    )
                  : null}
                {toggle(
                  t('document.sectionRestartNumbering', 'Restart page numbering'),
                  section.effectiveHeaderFooter.pageNumber.startAt !== null,
                  (value) => patchNumbering(section.index, value ? 1 : null),
                )}
                {section.breakBlock !== null ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-xs"
                    onClick={() => applyDoc(deleteSectionBreak(editor.getJSON(), section.index))}
                  >
                    {t('document.sectionDeleteBreak', 'Delete break')}
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'line-numbers' ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {selectField(
            'layout-line-number-mode',
            t('document.layoutLineNumbers', 'Line Numbers'),
            lineNumbers.mode,
            [
              ['none', t('document.layoutNone', 'None')],
              ['continuous', t('document.layoutContinuous', 'Continuous')],
              ['restart-page', t('document.layoutRestartPage', 'Restart each page')],
              ['restart-section', t('document.layoutRestartSection', 'Restart each section')],
            ],
            (value) =>
              patch({
                lineNumbers: { ...lineNumbers, mode: value as typeof lineNumbers.mode },
              }),
          )}
          {numberField(
            'layout-line-start',
            t('document.layoutStartAt', 'Start at'),
            lineNumbers.startAt,
            (value) => patch({ lineNumbers: { ...lineNumbers, startAt: Math.round(value) } }),
            { max: 9999, step: 1 },
          )}
          {numberField(
            'layout-line-count-by',
            t('document.layoutCountBy', 'Count by'),
            lineNumbers.countBy,
            (value) => patch({ lineNumbers: { ...lineNumbers, countBy: Math.round(value) } }),
            { min: 1, max: 100, step: 1 },
          )}
          {numberField(
            'layout-line-distance',
            t('document.layoutDistanceFromText', 'Distance from text (cm)'),
            lineNumbers.distanceCm,
            (value) => patch({ lineNumbers: { ...lineNumbers, distanceCm: value } }),
            { max: 5 },
          )}
          {toggle(
            t('document.layoutSuppressLineNumbers', 'Suppress for this paragraph'),
            attrs.suppressLineNumbers === true,
            (checked) => setAttr('suppressLineNumbers', checked ? true : null),
          )}
        </div>
      ) : null}

      {tab === 'hyphenation' ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {selectField(
            'layout-hyphenation-mode',
            t('document.layoutHyphenation', 'Hyphenation'),
            hyphenation.mode,
            [
              ['none', t('document.layoutNone', 'None')],
              ['automatic', t('document.layoutAutomatic', 'Automatic')],
              ['manual', t('document.layoutManual', 'Manual')],
            ],
            (value) =>
              patch({
                hyphenation: { ...hyphenation, mode: value as typeof hyphenation.mode },
              }),
          )}
          {numberField(
            'layout-hyphenation-zone',
            t('document.layoutHyphenationZone', 'Hyphenation zone (cm)'),
            hyphenation.zoneCm,
            (value) => patch({ hyphenation: { ...hyphenation, zoneCm: value } }),
            { max: 5 },
          )}
          {numberField(
            'layout-hyphenation-limit',
            t('document.layoutLimitConsecutive', 'Limit consecutive hyphens to'),
            hyphenation.limitConsecutive,
            (value) =>
              patch({
                hyphenation: { ...hyphenation, limitConsecutive: Math.round(value) },
              }),
            { max: 99, step: 1 },
          )}
          {toggle(
            t('document.layoutHyphenateCaps', 'Hyphenate words in CAPS'),
            hyphenation.hyphenateCaps,
            (checked) => patch({ hyphenation: { ...hyphenation, hyphenateCaps: checked } }),
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            onClick={() =>
              setCandidates(
                hyphenationCandidates(editor.state.doc.textContent, {
                  hyphenateCaps: hyphenation.hyphenateCaps,
                }),
              )
            }
          >
            {t('document.layoutManualReview', 'Manual review…')}
          </Button>
          {candidates !== null ? (
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {candidates.length === 0
                ? t('document.layoutNoCandidates', 'No hyphenation candidates.')
                : candidates.slice(0, 12).map((candidate) => (
                    <Button
                      key={candidate.word}
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-xs"
                      onClick={() => acceptHyphenation(candidate.word, candidate.breaks)}
                    >
                      {candidate.word} ✓
                    </Button>
                  ))}
            </span>
          ) : null}
        </div>
      ) : null}

      {tab === 'paragraph' ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {numberField(
            'layout-indent-left',
            t('document.layoutIndentLeft', 'Indent left (cm)'),
            attrNumber('indentLeftCm'),
            (value) => setAttr('indentLeftCm', value || null),
            { max: 10 },
          )}
          {numberField(
            'layout-indent-right',
            t('document.layoutIndentRight', 'Indent right (cm)'),
            attrNumber('indentRightCm'),
            (value) => setAttr('indentRightCm', value || null),
            { max: 10 },
          )}
          {numberField(
            'layout-spacing-before',
            t('document.layoutSpacingBefore', 'Spacing before (pt)'),
            attrNumber('spaceBeforePt'),
            (value) => setAttr('spaceBeforePt', value || null),
            { max: 200, step: 1 },
          )}
          {numberField(
            'layout-spacing-after',
            t('document.layoutSpacingAfter', 'Spacing after (pt)'),
            attrNumber('spaceAfterPt'),
            (value) => setAttr('spaceAfterPt', value || null),
            { max: 200, step: 1 },
          )}
        </div>
      ) : null}
    </div>
  );
}
