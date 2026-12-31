import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { addGuide } from '@dockflow/plugin-slide/functions/add-guide';
import { addSection } from '@dockflow/plugin-slide/functions/add-section';
import { clampZoom } from '@dockflow/plugin-slide/functions/clamp-zoom';
import { collapseAllOutline } from '@dockflow/plugin-slide/functions/collapse-all-outline';
import { collapseAllSections } from '@dockflow/plugin-slide/functions/collapse-all-sections';
import { deleteGuide } from '@dockflow/plugin-slide/functions/delete-guide';
import { fitZoomPercent } from '@dockflow/plugin-slide/functions/fit-zoom-percent';
import { grayscaleFilter } from '@dockflow/plugin-slide/functions/grayscale-filter';
import { moveGuide } from '@dockflow/plugin-slide/functions/move-guide';
import { moveSection } from '@dockflow/plugin-slide/functions/move-section';
import { moveSlide } from '@dockflow/plugin-slide/functions/move-slide';
import { notesPageModel } from '@dockflow/plugin-slide/functions/notes-page-model';
import { outlineDemote } from '@dockflow/plugin-slide/functions/outline-demote';
import { outlineLines } from '@dockflow/plugin-slide/functions/outline-lines';
import { outlinePromote } from '@dockflow/plugin-slide/functions/outline-promote';
import { readingViewModel } from '@dockflow/plugin-slide/functions/reading-view-model';
import { recolourGuide } from '@dockflow/plugin-slide/functions/recolour-guide';
import { removeSection } from '@dockflow/plugin-slide/functions/remove-section';
import { renameSection } from '@dockflow/plugin-slide/functions/rename-section';
import { sectionList } from '@dockflow/plugin-slide/functions/section-list';
import { setOutlineCollapsed } from '@dockflow/plugin-slide/functions/set-outline-collapsed';
import { setSectionCollapsed } from '@dockflow/plugin-slide/functions/set-section-collapsed';
import { setShapeGrayscale } from '@dockflow/plugin-slide/functions/set-shape-grayscale';
import { setViewSettings } from '@dockflow/plugin-slide/functions/set-view-settings';
import { sorterCells } from '@dockflow/plugin-slide/functions/sorter-cells';
import { statusBarModel } from '@dockflow/plugin-slide/functions/status-bar-model';
import { zoomLinks } from '@dockflow/plugin-slide/functions/zoom-links';
import { zoomToSelectionPercent } from '@dockflow/plugin-slide/functions/zoom-to-selection-percent';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { normalizeViewSettings } from '../../functions/normalize-view-settings';
import type { Slide, SlideDeck, SlideShape, SlideViewSettings } from '../../functions/slide-model';
import {
  GRAYSCALE_SETTINGS,
  type GrayscaleSetting,
  VIEW_MODES,
  type ViewMode,
  ZOOM_PRESETS,
} from '../../functions/slide-view';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-start text-sm hover:bg-accent disabled:opacity-50';

export interface SlideViewSectionProps {
  deck: SlideDeck;
  slide: Slide;
  slideIndex: number;
  selected: SlideShape | null;
  onReplaceDeck: (deck: SlideDeck) => void;
  onJumpToSlide: (index: number) => void;
  onPresent: (fromBeginning: boolean) => void;
}

/** View (slice 21, §11): modes, outline, sorter, notes page, reading,
 * panes, ruler/grid/guides, zoom, colour mode, sections, chrome. */
export function SlideViewSection(props: SlideViewSectionProps) {
  const { t } = useTranslation();
  const { deck, slideIndex } = props;
  const s = normalizeViewSettings(deck.viewSettings);
  const [sectionName, setSectionName] = useState('');
  const [rename, setRename] = useState<Record<string, string>>({});

  const outline = useMemo(() => outlineLines(deck), [deck]);
  const sorter = useMemo(() => sorterCells(deck), [deck]);
  const sections = useMemo(() => sectionList(deck), [deck]);
  const links = useMemo(() => zoomLinks(deck), [deck]);
  const notesPage = notesPageModel(deck, slideIndex);
  const reading = readingViewModel(deck, slideIndex);
  const bar = statusBarModel(deck, slideIndex);

  const set = (patch: Partial<SlideViewSettings>) =>
    props.onReplaceDeck(setViewSettings(deck, patch));
  const check = (label: string, value: boolean, key: keyof SlideViewSettings) => (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox
        checked={value}
        onCheckedChange={(e) => set({ [key]: e } as Partial<SlideViewSettings>)}
      />
      {label}
    </label>
  );
  const select = <T extends string>(
    label: string,
    value: T,
    options: readonly T[],
    onChange: (v: T) => void,
  ) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-xs text-muted-foreground">{label}</span>
      <ChoiceSelect className={inputClass} value={value} onValueChange={(e) => onChange(e as T)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </ChoiceSelect>
    </label>
  );

  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-medium">{t('slide.view')}</h3>
      {select(t('slide.viewMode'), s.mode, VIEW_MODES, (mode: ViewMode) => {
        set({ mode });
        if (mode === 'slideShow') props.onPresent(false);
      })}
      <p className="text-xs text-muted-foreground">
        {t('slide.viewStatusBar')}: {bar.slide}/{bar.total} · {bar.language} · {bar.comments}{' '}
        {t('slide.viewComments')} · {bar.view} · {bar.zoomPercent}%
        {bar.fitToWindow ? ` · ${t('slide.viewFit')}` : ''}
      </p>

      <h4 className="mt-1 font-medium">{t('slide.viewOutline')}</h4>
      {check(t('slide.viewShowFormatting'), s.outlineShowFormatting, 'outlineShowFormatting')}
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(collapseAllOutline(deck, true))}
        >
          {t('slide.viewCollapseAll')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(collapseAllOutline(deck, false))}
        >
          {t('slide.viewExpandAll')}
        </Button>
      </div>
      <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
        {outline
          .filter((line) => !line.collapsed)
          .map((line) => (
            <div
              key={`${line.slideId}-${line.shapeId}-${line.lineIndex}`}
              className="flex items-center gap-1 text-sm"
              style={{ paddingInlineStart: `${line.level * 12}px` }}
            >
              <Button
                variant="plain"
                size="none"
                type="button"
                className="flex-1 truncate text-start hover:underline"
                style={s.outlineShowFormatting && line.isTitle ? { fontWeight: 600 } : undefined}
                onClick={() => props.onJumpToSlide(line.slideIndex)}
              >
                {line.text || '—'}
                {line.hidden ? ` (${t('slide.viewHidden')})` : ''}
              </Button>
              {!line.isTitle && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className={buttonClass}
                    aria-label={t('slide.viewPromote')}
                    onClick={() =>
                      props.onReplaceDeck(
                        outlinePromote(deck, line.slideIndex, line.shapeId, line.lineIndex),
                      )
                    }
                  >
                    ←
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className={buttonClass}
                    aria-label={t('slide.viewDemote')}
                    onClick={() =>
                      props.onReplaceDeck(
                        outlineDemote(deck, line.slideIndex, line.shapeId, line.lineIndex),
                      )
                    }
                  >
                    →
                  </Button>
                </>
              )}
              {line.isTitle && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className={buttonClass}
                    aria-label={t('slide.viewCollapseLevel')}
                    onClick={() =>
                      props.onReplaceDeck(
                        setOutlineCollapsed(deck, 0, !s.outlineCollapsedLevels.includes(0)),
                      )
                    }
                  >
                    ±
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className={buttonClass}
                    aria-label={t('slide.viewMoveUp')}
                    onClick={() =>
                      props.onReplaceDeck(moveSlide(deck, line.slideIndex, line.slideIndex - 1))
                    }
                  >
                    ↑
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className={buttonClass}
                    aria-label={t('slide.viewMoveDown')}
                    onClick={() =>
                      props.onReplaceDeck(moveSlide(deck, line.slideIndex, line.slideIndex + 1))
                    }
                  >
                    ↓
                  </Button>
                </>
              )}
            </div>
          ))}
      </div>

      <h4 className="mt-1 font-medium">{t('slide.viewSorter')}</h4>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-xs text-muted-foreground">
          {t('slide.viewSorterZoom')}: {s.sorterZoomPercent}%
        </span>
        <input
          type="range"
          min={10}
          max={400}
          value={s.sorterZoomPercent}
          onChange={(e) => set({ sorterZoomPercent: clampZoom(Number(e.target.value)) })}
        />
      </label>
      <div className="flex max-h-40 flex-col gap-1 overflow-y-auto text-sm">
        {sorter.map((cell) => (
          <Button
            variant="plain"
            size="none"
            key={cell.slideId}
            type="button"
            className="truncate text-start hover:underline"
            onClick={() => props.onJumpToSlide(cell.slideIndex)}
          >
            {cell.slideIndex + 1}. {cell.title || '—'}
            {cell.section ? ` · ${cell.section}` : ''}
            {cell.hasTransition ? ' · ⧉' : ''}
            {cell.animationCount ? ` · ✦${cell.animationCount}` : ''}
            {cell.timingMs ? ` · ${(cell.timingMs / 1000).toFixed(1)}s` : ''}
            {cell.hidden ? ` · ${t('slide.viewHidden')}` : ''}
          </Button>
        ))}
      </div>

      <h4 className="mt-1 font-medium">{t('slide.viewNotesPage')}</h4>
      <p className="text-sm">
        {notesPage.title} — {notesPage.notes || t('slide.viewNoNotes')}
      </p>
      <p className="text-xs text-muted-foreground">
        {notesPage.header} · {notesPage.footer} · {notesPage.widthIn}×{notesPage.heightIn} in
      </p>
      {check(t('slide.viewNotesPane'), s.showNotesPane, 'showNotesPane')}
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-xs text-muted-foreground">
          {t('slide.viewNotesHeight')}: {s.notesPaneHeightPx}px
        </span>
        <input
          type="range"
          min={40}
          max={600}
          value={s.notesPaneHeightPx}
          onChange={(e) => set({ notesPaneHeightPx: Number(e.target.value) })}
        />
      </label>
      {check(t('slide.viewCommentsPane'), s.showCommentsPane, 'showCommentsPane')}
      <p className="text-xs text-muted-foreground">
        {t('slide.viewReading')}: {reading.current + 1}/{reading.total} · Esc {t('slide.viewExit')}
      </p>

      <h4 className="mt-1 font-medium">{t('slide.viewGridGuides')}</h4>
      {check(t('slide.viewRuler'), s.showRuler, 'showRuler')}
      {check(t('slide.viewGridlines'), s.showGridlines, 'showGridlines')}
      {check(t('slide.viewGuides'), s.showGuides, 'showGuides')}
      {check(t('slide.viewSnapGrid'), s.snapToGrid, 'snapToGrid')}
      {check(t('slide.viewSnapGuides'), s.snapToGuides, 'snapToGuides')}
      {check(t('slide.viewSnapShapes'), s.snapToShapes, 'snapToShapes')}
      {check(t('slide.viewDisplayGrid'), s.displayGridOnScreen, 'displayGridOnScreen')}
      {check(t('slide.viewGridDefault'), s.gridDefaultForNew, 'gridDefaultForNew')}
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-xs text-muted-foreground">{t('slide.viewGridSpacing')}</span>
        <NumericInput
          className={inputClass}
          step={0.01}
          min={0.01}
          max={5}
          unit="in"
          aria-label={t('slide.viewGridSpacing')}
          value={s.gridSpacingIn}
          onChange={(gridSpacingIn) => set({ gridSpacingIn })}
        />
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(addGuide(deck, 'vertical', deck.widthIn / 2))}
        >
          {t('slide.viewAddVerticalGuide')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(addGuide(deck, 'horizontal', deck.heightIn / 2))}
        >
          {t('slide.viewAddHorizontalGuide')}
        </Button>
      </div>
      {s.guides.map((guide) => (
        <div key={guide.id} className="flex items-center gap-1 text-sm">
          <span className="flex-1">
            {guide.orientation} · {guide.positionIn.toFixed(2)} in
          </span>
          <NumericInput
            step={0.1}
            unit="in"
            className="w-20 px-1 py-1"
            value={guide.positionIn}
            aria-label={t('slide.viewGuidePosition')}
            onChange={(positionIn) => props.onReplaceDeck(moveGuide(deck, guide.id, positionIn))}
          />
          <ColorPicker
            compact
            value={guide.color}
            label={t('slide.viewGuideColour')}
            onChange={(color) => props.onReplaceDeck(recolourGuide(deck, guide.id, color))}
          />
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={() => props.onReplaceDeck(deleteGuide(deck, guide.id))}
          >
            {t('slide.viewDeleteGuide')}
          </Button>
        </div>
      ))}

      <h4 className="mt-1 font-medium">{t('slide.viewZoom')}</h4>
      <div className="flex flex-wrap gap-1">
        {ZOOM_PRESETS.map((preset) => (
          <Button
            variant="outline"
            size="sm"
            key={preset}
            type="button"
            className={buttonClass}
            onClick={() => set({ zoomPercent: preset, fitToWindow: false })}
          >
            {preset}%
          </Button>
        ))}
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() =>
            set({
              zoomPercent: fitZoomPercent(deck, window.innerWidth, window.innerHeight),
              fitToWindow: true,
            })
          }
        >
          {t('slide.viewFit')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={!props.selected}
          onClick={() =>
            props.selected &&
            set({
              zoomPercent: zoomToSelectionPercent(
                props.selected,
                window.innerWidth,
                window.innerHeight,
              ),
              fitToWindow: false,
            })
          }
        >
          {t('slide.viewZoomSelection')}
        </Button>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-xs text-muted-foreground">
          {t('slide.viewZoom')}: {s.zoomPercent}%
        </span>
        <input
          type="range"
          min={10}
          max={400}
          value={s.zoomPercent}
          onChange={(e) =>
            set({ zoomPercent: clampZoom(Number(e.target.value)), fitToWindow: false })
          }
        />
      </label>

      <h4 className="mt-1 font-medium">{t('slide.viewColour')}</h4>
      {select(
        t('slide.viewColourMode'),
        s.colorMode,
        ['color', 'grayscale', 'blackAndWhite'] as const,
        (colorMode) => set({ colorMode }),
      )}
      {props.selected &&
        select(
          t('slide.viewObjectGrayscale'),
          props.selected.grayscaleSetting,
          GRAYSCALE_SETTINGS,
          (setting: GrayscaleSetting) =>
            props.selected &&
            props.onReplaceDeck(setShapeGrayscale(deck, slideIndex, props.selected.id, setting)),
        )}
      <p className="text-xs text-muted-foreground">
        {t('slide.viewPreviewFilter')}:{' '}
        {grayscaleFilter(s.colorMode, props.selected?.grayscaleSetting ?? 'automatic')}
      </p>

      <h4 className="mt-1 font-medium">{t('slide.viewSections')}</h4>
      <div className="flex gap-2">
        <Input
          className={inputClass}
          value={sectionName}
          placeholder={t('slide.viewSectionName')}
          aria-label={t('slide.viewSectionName')}
          onChange={(e) => setSectionName(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => {
            props.onReplaceDeck(addSection(deck, slideIndex, sectionName));
            setSectionName('');
          }}
        >
          {t('slide.viewAddSection')}
        </Button>
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(collapseAllSections(deck, true))}
        >
          {t('slide.viewCollapseAll')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => props.onReplaceDeck(collapseAllSections(deck, false))}
        >
          {t('slide.viewExpandAll')}
        </Button>
      </div>
      {sections.map((section) => (
        <div key={section.name} className="flex flex-col gap-1 text-sm">
          <div className="flex items-center gap-1">
            <Button
              variant="plain"
              size="none"
              type="button"
              className="flex-1 truncate text-start font-medium hover:underline"
              onClick={() =>
                section.slideIndexes[0] !== undefined &&
                props.onJumpToSlide(section.slideIndexes[0])
              }
            >
              {section.collapsed ? '▸' : '▾'} {section.name} ({section.count})
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              aria-label={t('slide.viewMoveUp')}
              onClick={() => props.onReplaceDeck(moveSection(deck, section.name, -1))}
            >
              ↑
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              aria-label={t('slide.viewMoveDown')}
              onClick={() => props.onReplaceDeck(moveSection(deck, section.name, 1))}
            >
              ↓
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() =>
                props.onReplaceDeck(setSectionCollapsed(deck, section.name, !section.collapsed))
              }
            >
              {section.collapsed ? t('slide.viewExpand') : t('slide.viewCollapse')}
            </Button>
          </div>
          <div className="flex gap-1">
            <Input
              className={inputClass}
              value={rename[section.name] ?? section.name}
              aria-label={t('slide.viewRenameSection')}
              onChange={(e) => setRename({ ...rename, [section.name]: e.target.value })}
            />
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() =>
                props.onReplaceDeck(
                  renameSection(deck, section.name, rename[section.name] ?? section.name),
                )
              }
            >
              {t('slide.viewRenameSection')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => props.onReplaceDeck(removeSection(deck, section.name, false))}
            >
              {t('slide.viewRemoveSection')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => props.onReplaceDeck(removeSection(deck, section.name, true))}
            >
              {t('slide.viewRemoveSectionSlides')}
            </Button>
          </div>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">
        {t('slide.viewZoomLinks')}: {links.length}
        {links.map((link) => ` · ${link.kind}→${link.target}`).join('')}
      </p>

      <h4 className="mt-1 font-medium">{t('slide.viewChrome')}</h4>
      {check(t('slide.viewStatusNotes'), s.statusBarNotes, 'statusBarNotes')}
      {check(t('slide.viewStatusComments'), s.statusBarComments, 'statusBarComments')}
      {select(
        t('slide.viewRibbon'),
        s.ribbonDisplay,
        ['autoHide', 'showTabs', 'showTabsAndCommands'] as const,
        (ribbonDisplay) => set({ ribbonDisplay }),
      )}
      {select(
        t('slide.viewQuickAccess'),
        s.quickAccessPosition,
        ['above', 'below', 'hidden'] as const,
        (quickAccessPosition) => set({ quickAccessPosition }),
      )}
      {select(
        t('slide.viewTaskPane'),
        s.taskPaneDock,
        ['right', 'left', 'floating', 'hidden'] as const,
        (taskPaneDock) => set({ taskPaneDock }),
      )}
      {select(
        t('slide.viewOfficeTheme'),
        s.officeTheme,
        ['colorful', 'darkGray', 'black', 'white', 'system'] as const,
        (officeTheme) => set({ officeTheme }),
      )}
      {select(
        t('slide.viewWindow'),
        s.windowArrangement,
        ['cascade', 'tile', 'split'] as const,
        (windowArrangement) => set({ windowArrangement }),
      )}
      <p className="text-xs text-muted-foreground">{t('slide.viewMacros')}</p>
    </section>
  );
}
