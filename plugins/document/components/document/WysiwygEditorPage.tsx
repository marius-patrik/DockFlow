import type { immersiveTransform } from '../../functions/immersive-transform';
import type { outlineEntries } from '../../functions/outline-entries';
import { rulerTicks } from '../../functions/ruler-ticks';
import type { statusStats } from '../../functions/status-stats';
/** Extracted from WysiwygEditor (ratchet split); behaviour unchanged. */

import { Button } from '@dockflow/lib/components/ui/button';
import { type Editor, EditorContent } from '@tiptap/react';
import type { CSSProperties } from 'react';
import {
  borderArtGlyph,
  designCssVariables,
  type normalizeDocumentDesign,
  pageBackgroundCss,
  pageBorderCss,
} from '../../functions/design';
import type { PageSetup } from '../../functions/document';
import { headerFooterConfig, resolveHeaderFooter } from '../../functions/header-footer';
import { resolveLayout } from '../../functions/layout';
import { VIEW_MODES, type ViewSettings } from '../../functions/view';
import { clampZoom, PAPER_WIDTH_CM } from './wysiwyg-extensions';

interface WysiwygEditorPageProps {
  pageSetup: PageSetup;
  documentTitle: string | undefined;
  design: ReturnType<typeof normalizeDocumentDesign> | null;
  t: import('i18next').TFunction<'translation', undefined>;
  editor: Editor;
  setEditorPaneOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setReviewTab: import('react').Dispatch<
    import('react').SetStateAction<'comments' | 'tracking' | 'thesaurus' | 'word-count' | null>
  >;
  setAccessibilityOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setPrintOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  viewSettings: ViewSettings;
  setViewSettings: import('react').Dispatch<import('react').SetStateAction<ViewSettings>>;
  setCapsLock: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  setNumLock: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  showMarks: boolean;
  setToolBar: import('react').Dispatch<
    import('react').SetStateAction<
      'highlight' | 'colour' | 'table' | 'zoom' | 'font' | 'character-layout' | 'picture' | null
    >
  >;
  zoom: number;
  setZoom: import('react').Dispatch<import('react').SetStateAction<number>>;
  viewEntries: ReturnType<typeof outlineEntries>;
  viewStatus: ReturnType<typeof statusStats>;
  immersive: ReturnType<typeof immersiveTransform>;
  pageBackground: string | undefined;
  pageColour: string | undefined;
}

export function WysiwygEditorPage({
  pageSetup,
  documentTitle,
  design,
  t,
  editor,
  setEditorPaneOpen,
  setReviewTab,
  setAccessibilityOpen,
  setPrintOpen,
  viewSettings,
  setViewSettings,
  setCapsLock,
  setNumLock,
  showMarks,
  setToolBar,
  zoom,
  setZoom,
  viewEntries,
  viewStatus,
  immersive,
  pageBackground,
  pageColour,
}: WysiwygEditorPageProps) {
  return (
    <>
      {/* Page surface */}
      <div
        role="application"
        aria-label={t('document.pageSurface', 'Document page')}
        className={`min-h-0 flex-1 overflow-auto px-6 py-6 ${viewSettings.mode === 'focus' ? 'bg-black' : viewSettings.mode === 'web' ? 'bg-background' : 'bg-muted/40'}`}
        onWheel={(event) => {
          if (event.ctrlKey || event.metaKey) {
            event.preventDefault();
            setZoom((value) => clampZoom(value + (event.deltaY < 0 ? 10 : -10)));
          }
        }}
        onKeyDown={(event) => {
          setCapsLock(event.getModifierState?.('CapsLock') ?? false);
          setNumLock(event.getModifierState?.('NumLock') ?? false);
        }}
      >
        {viewSettings.rulers ? (
          <div
            aria-hidden
            className="mx-auto flex justify-between text-micro text-muted-foreground"
            style={{ width: `min(100%, ${PAPER_WIDTH_CM[pageSetup.paper]}cm)` }}
          >
            {rulerTicks(PAPER_WIDTH_CM[pageSetup.paper]).map((tick) => (
              <span key={tick.cm} className={tick.major ? '' : 'opacity-40'}>
                {tick.label ?? '|'}
              </span>
            ))}
          </div>
        ) : null}
        <div className={viewSettings.split ? 'grid grid-cols-2 gap-4' : undefined}>
          <div
            className={`dockflow-doc-page dockflow-doc-editor relative mx-auto rounded-sm${showMarks ? ' dockflow-doc-show-marks' : ''} dockflow-doc-view-${viewSettings.mode}${viewSettings.mode === 'outline' && !viewSettings.outlineShowFormatting ? ' dockflow-doc-outline-plain' : ''}${viewSettings.mode === 'outline' && viewSettings.outlineFirstLineOnly ? ' dockflow-doc-outline-first-line' : ''}`}
            style={
              {
                width:
                  viewSettings.mode === 'web' || viewSettings.mode === 'draft'
                    ? '100%'
                    : viewSettings.mode === 'immersive'
                      ? `min(100%, ${immersive.columnWidthCh}ch)`
                      : viewSettings.mode === 'read'
                        ? 'min(100%, 1100px)'
                        : `min(100%, ${resolveLayout(pageSetup, { widthCm: PAPER_WIDTH_CM[pageSetup.paper], heightCm: PAPER_WIDTH_CM[pageSetup.paper] * Math.SQRT2 }).widthCm}cm)`,
                padding:
                  viewSettings.mode === 'web' || viewSettings.mode === 'draft'
                    ? '1rem'
                    : `${pageSetup.marginCm + (pageSetup.gutterPosition === 'top' ? (pageSetup.gutterCm ?? 0) : 0)}cm ${pageSetup.marginCm}cm ${pageSetup.marginCm}cm ${pageSetup.marginCm + (pageSetup.gutterPosition !== 'top' ? (pageSetup.gutterCm ?? 0) : 0)}cm`,
                fontFamily:
                  viewSettings.draftFont && viewSettings.mode === 'draft'
                    ? 'ui-monospace, monospace'
                    : pageSetup.fontFamily,
                fontSize: `${pageSetup.fontSizePt * (viewSettings.mode === 'read' ? viewSettings.readTextSize / 100 : 1)}pt`,
                zoom: zoom / 100,
                background: pageBackground,
                color: pageColour,
                backgroundImage: viewSettings.gridlines
                  ? `linear-gradient(to right, rgb(127 127 127 / 0.18) 1px, transparent 1px), linear-gradient(to bottom, rgb(127 127 127 / 0.18) 1px, transparent 1px)`
                  : undefined,
                backgroundSize: viewSettings.gridlines
                  ? `${viewSettings.grid.spacingCm}cm ${viewSettings.grid.spacingCm}cm`
                  : undefined,
                backgroundPosition: viewSettings.gridlines
                  ? `${viewSettings.grid.originXCm}cm ${viewSettings.grid.originYCm}cm`
                  : undefined,
                lineHeight: viewSettings.mode === 'immersive' ? immersive.lineHeight : undefined,
                letterSpacing:
                  viewSettings.mode === 'immersive' ? `${immersive.letterSpacingEm}em` : undefined,
                marginLeft: viewSettings.verticalRuler ? '1.5rem' : undefined,
                ...(design
                  ? {
                      ...designCssVariables(design),
                      color: pageColour ?? design.colours.text,
                      background:
                        pageBackground ??
                        (pageBackgroundCss(design.pageBackground) || design.colours.background),
                    }
                  : {}),
              } as CSSProperties
            }
          >
            {design && design.watermark.kind === 'text' ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                <span
                  style={{
                    fontFamily: design.watermark.fontFamily,
                    fontSize: `${design.watermark.sizePt}pt`,
                    color: design.watermark.colour,
                    opacity: design.watermark.opacity,
                    transform:
                      design.watermark.layout === 'diagonal' ? 'rotate(-45deg)' : undefined,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {design.watermark.text}
                </span>
              </div>
            ) : null}
            {design && design.watermark.kind === 'picture' && design.watermark.picture ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                <img
                  src={design.watermark.picture}
                  alt=""
                  style={{
                    width: `${design.watermark.scale * 100}%`,
                    opacity: design.watermark.opacity,
                    filter: design.watermark.washout ? 'grayscale(1) brightness(1.6)' : undefined,
                  }}
                />
              </div>
            ) : null}
            {design && pageBorderCss(design.pageBorder) ? (
              <div
                aria-hidden
                className="pointer-events-none absolute"
                style={{
                  inset: `${pageBorderCss(design.pageBorder)?.insetPt}pt`,
                  border: pageBorderCss(design.pageBorder)?.border,
                  outline: pageBorderCss(design.pageBorder)?.outline,
                }}
              >
                {design.pageBorder.style === 'art' ? (
                  <span
                    className="absolute inset-x-0 -top-3 overflow-hidden text-center text-xs tracking-spread"
                    style={{ color: design.pageBorder.colour }}
                  >
                    {borderArtGlyph(design.pageBorder.art).repeat(40)}
                  </span>
                ) : null}
              </div>
            ) : null}
            <div className="relative">
              {(() => {
                const resolved = resolveHeaderFooter(headerFooterConfig(pageSetup), {
                  page: 1,
                  title: documentTitle ?? '',
                });
                const zoneRow = (zones: typeof resolved.header, className: string) =>
                  zones.left || zones.center || zones.right ? (
                    <div
                      className={`grid grid-cols-[1fr_auto_1fr] text-relative-sm opacity-60 ${className}`}
                    >
                      <span>{zones.left}</span>
                      <span className="text-center">{zones.center}</span>
                      <span className="text-right">{zones.right}</span>
                    </div>
                  ) : null;
                return (
                  <>
                    {resolved.marginPageNumber ? (
                      <div
                        className={`text-relative-sm opacity-60 ${resolved.marginSide === 'right' ? 'text-right' : ''}`}
                      >
                        {resolved.marginPageNumber}
                      </div>
                    ) : null}
                    {zoneRow(resolved.header, 'mb-6')}
                    <div
                      style={{
                        columnCount:
                          viewSettings.mode === 'read'
                            ? viewSettings.readColumns
                            : resolveLayout(pageSetup).columns.count,
                        columnGap: `${resolveLayout(pageSetup).columns.spacingCm}cm`,
                        columnRule: resolveLayout(pageSetup).columns.lineBetween
                          ? '1px solid currentColor'
                          : undefined,
                        hyphens:
                          resolveLayout(pageSetup).hyphenation.mode === 'automatic'
                            ? 'auto'
                            : 'manual',
                      }}
                    >
                      <EditorContent editor={editor} />
                    </div>
                    {zoneRow(resolved.footer, 'mt-6')}
                  </>
                );
              })()}
            </div>
          </div>
          {viewSettings.split ? (
            <aside
              className="dockflow-doc-page mx-auto overflow-auto rounded-sm p-6"
              style={{ background: pageBackground, color: pageColour, zoom: zoom / 100 }}
              aria-label={t('document.viewSplitPane', 'Split view (same document)')}
            >
              {viewEntries.map((entry) => (
                <p
                  key={entry.index}
                  style={{
                    fontWeight: entry.level ? 700 : undefined,
                    fontSize: entry.level ? `${1.6 - entry.level * 0.1}em` : undefined,
                  }}
                >
                  {entry.text || '\u00a0'}
                </p>
              ))}
            </aside>
          ) : null}
        </div>
      </div>
      {/* Status bar: one token-height row, never wraps. The item strip
          scrolls horizontally inside min-w-0 (items nowrap/shrink-0, so
          nothing truncates mid-label or paints a second row over the
          shell status bar and its search/Ctrl+K below); the zoom group
          is pinned outside the strip and always fully visible. Height,
          gap, padding and type come from the same --statusbar-* tokens
          as the shell bar (AppFooter), items are exactly
          --statusbar-element-height tall. */}
      <div
        data-document-statusbar
        className="flex h-(--statusbar-height-px) shrink-0 items-center gap-(--statusbar-item-gap) border-t border-(--statusbar-border) bg-(--statusbar-background) px-(--shell-spacing) text-(length:--statusbar-font-size,0.75rem) text-(--statusbar-foreground)"
      >
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-(--statusbar-item-gap) overflow-x-auto overflow-y-hidden [mask-image:linear-gradient(to_right,black_calc(100%-var(--label-fade-width)),transparent)]">
          {VIEW_MODES.map((mode) => (
            <Button
              variant="ghost"
              size="none"
              key={mode}
              type="button"
              aria-pressed={viewSettings.mode === mode}
              className={`h-(--statusbar-element-height) shrink-0 rounded-(--statusbar-item-radius) px-(--statusbar-item-padding-x) whitespace-nowrap capitalize ${
                viewSettings.mode === mode ? 'font-semibold text-foreground' : ''
              }`}
              onClick={() => setViewSettings((v) => ({ ...v, mode }))}
            >
              {t(`document.viewMode.${mode}`, mode)}
            </Button>
          ))}
          {viewSettings.statusItems.includes('page') ? (
            <span className="shrink-0 px-(--statusbar-item-padding-x) whitespace-nowrap text-muted-foreground">
              {t('document.viewPage', 'Page')} {viewStatus.page} / {viewStatus.pages}
            </span>
          ) : null}
          {viewSettings.statusItems.includes('words') ? (
            <Button
              variant="ghost"
              size="none"
              type="button"
              className="h-(--statusbar-element-height) shrink-0 rounded-(--statusbar-item-radius) px-(--statusbar-item-padding-x) whitespace-nowrap"
              onClick={() => setReviewTab('word-count')}
            >
              {viewStatus.words} {t('document.words', 'words')}
            </Button>
          ) : null}
          {viewSettings.statusItems.includes('proofing') ? (
            <Button
              variant="ghost"
              size="none"
              type="button"
              className="h-(--statusbar-element-height) shrink-0 rounded-(--statusbar-item-radius) px-(--statusbar-item-padding-x) whitespace-nowrap"
              onClick={() => setEditorPaneOpen(true)}
            >
              {t('document.proofing', 'Proofing')}: {viewStatus.proofingIssues}
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="none"
            type="button"
            className="h-(--statusbar-element-height) shrink-0 rounded-(--statusbar-item-radius) px-(--statusbar-item-padding-x) whitespace-nowrap"
            onClick={() => setAccessibilityOpen((open) => !open)}
          >
            {t('document.a11yTitle', 'Accessibility')}
          </Button>
          <Button
            variant="ghost"
            size="none"
            type="button"
            className="h-(--statusbar-element-height) shrink-0 rounded-(--statusbar-item-radius) px-(--statusbar-item-padding-x) whitespace-nowrap"
            onClick={() => setPrintOpen((open) => !open)}
          >
            {t('document.printTitle', 'Print')}
          </Button>
          {viewSettings.statusItems.includes('language') ? (
            <span className="shrink-0 px-(--statusbar-item-padding-x) whitespace-nowrap text-muted-foreground">
              {viewStatus.language}
            </span>
          ) : null}
          {viewSettings.statusItems.includes('track-changes') ? (
            <span className="shrink-0 px-(--statusbar-item-padding-x) whitespace-nowrap text-muted-foreground">
              {t('document.trackChanges', 'Track changes')}:{' '}
              {viewStatus.trackChanges ? t('document.on', 'on') : t('document.off', 'off')}
            </span>
          ) : null}
          {viewSettings.statusItems.includes('section') ? (
            <span className="shrink-0 px-(--statusbar-item-padding-x) whitespace-nowrap text-muted-foreground">
              {t('document.section', 'Section')} {viewStatus.section}
            </span>
          ) : null}
          {viewSettings.statusItems.includes('line-column') ? (
            <span className="shrink-0 px-(--statusbar-item-padding-x) whitespace-nowrap text-muted-foreground">
              {t('document.line', 'Line')} {viewStatus.line}, {t('document.column', 'Column')}{' '}
              {viewStatus.column}
            </span>
          ) : null}
          {viewSettings.statusItems.includes('locks') ? (
            <span className="shrink-0 px-(--statusbar-item-padding-x) whitespace-nowrap text-muted-foreground">
              Caps {viewStatus.capsLock ? 'on' : 'off'} · Num {viewStatus.numLock ? 'on' : 'off'}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-(--statusbar-item-gap)">
          <Button
            variant="ghost"
            size="none"
            type="button"
            aria-label={t('document.zoomOut', 'Zoom out')}
            className="h-(--statusbar-element-height) shrink-0 rounded-(--statusbar-item-radius) px-(--statusbar-item-padding-x) whitespace-nowrap"
            onClick={() => setZoom((v) => clampZoom(v - 10))}
          >
            −
          </Button>
          <Button
            variant="ghost"
            size="none"
            type="button"
            className="h-(--statusbar-element-height) shrink-0 rounded-(--statusbar-item-radius) px-(--statusbar-item-padding-x) whitespace-nowrap"
            onClick={() => setToolBar('zoom')}
          >
            {zoom}%
          </Button>
          <Button
            variant="ghost"
            size="none"
            type="button"
            aria-label={t('document.zoomIn', 'Zoom in')}
            className="h-(--statusbar-element-height) shrink-0 rounded-(--statusbar-item-radius) px-(--statusbar-item-padding-x) whitespace-nowrap"
            onClick={() => setZoom((v) => clampZoom(v + 10))}
          >
            +
          </Button>
        </div>
      </div>
    </>
  );
}
