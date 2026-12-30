/** Extracted from WysiwygEditor (ratchet split); behaviour unchanged. */

import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { HexColorPicker } from 'react-colorful';
import { DocumentAccessibilityBar } from '@/components/document/DocumentAccessibilityBar';
import { DocumentBackstageBar } from '@/components/document/DocumentBackstageBar';
import { DocumentChartBar } from '@/components/document/DocumentChartBar';
import { DocumentCollaborationBar } from '@/components/document/DocumentCollaborationBar';
import { DocumentContentControlsBar } from '@/components/document/DocumentContentControlsBar';
import { DocumentCoreEditingBar } from '@/components/document/DocumentCoreEditingBar';
import { type DesignTab, DocumentDesignBar } from '@/components/document/DocumentDesignBar';
import { DocumentDictateBar } from '@/components/document/DocumentDictateBar';
import { DocumentDrawBar } from '@/components/document/DocumentDrawBar';
import { DocumentEditingBar } from '@/components/document/DocumentEditingBar';
import { DocumentEditorBar } from '@/components/document/DocumentEditorBar';
import { DocumentFieldsBar, type FieldsSettings } from '@/components/document/DocumentFieldsBar';
import { DocumentFindBar, type DocumentFindMode } from '@/components/document/DocumentFindBar';
import { DocumentFormatsBar } from '@/components/document/DocumentFormatsBar';
import {
  DocumentHeaderFooterBar,
  type HeaderFooterTab,
} from '@/components/document/DocumentHeaderFooterBar';
import { DocumentInsertBar } from '@/components/document/DocumentInsertBar';
import { DocumentLayoutBar, type LayoutTab } from '@/components/document/DocumentLayoutBar';
import { DocumentLinksBar, type DocumentLinksTab } from '@/components/document/DocumentLinksBar';
import { DocumentMacrosBar } from '@/components/document/DocumentMacrosBar';
import { DocumentMailingsBar } from '@/components/document/DocumentMailingsBar';
import { DocumentPictureBar } from '@/components/document/DocumentPictureBar';
import { DocumentPrintBar } from '@/components/document/DocumentPrintBar';
import {
  DocumentReferencesBar,
  type DocumentReferencesTab,
} from '@/components/document/DocumentReferencesBar';
import { DocumentReviewBar } from '@/components/document/DocumentReviewBar';
import { DocumentShapesBar } from '@/components/document/DocumentShapesBar';
import { DocumentShortcutsBar } from '@/components/document/DocumentShortcutsBar';
import { DocumentSmartArtBar } from '@/components/document/DocumentSmartArtBar';
import {
  DocumentSymbolsBar,
  type DocumentSymbolsTab,
} from '@/components/document/DocumentSymbolsBar';
import { DocumentTableBar } from '@/components/document/DocumentTableBar';
import { DocumentTextBar, type DocumentTextTab } from '@/components/document/DocumentTextBar';
import { DocumentVerificationBar } from '@/components/document/DocumentVerificationBar';
import { DocumentViewBar } from '@/components/document/DocumentViewBar';
import {
  autoFormatDocument,
  saveAutoCorrectOptions,
  saveUserAutoText,
} from '@/components/document/document-editing';
import { NumericInput } from '@/components/numeric-input';
import { OptionalNumericInput } from '@/components/optional-numeric-input';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import type { PageSetup } from '@/lib/document';
import type { AutoCorrectOptions } from '@/lib/document/autocorrect';
import { isEmptyCharacterFormat } from '@/lib/document/is-empty-character-format';
import { SHORTCUT_CATEGORIES } from '@/lib/document/keyboard-shortcuts';
import { keytipsFor } from '@/lib/document/keytips-for';
import { normalizeCharacterFormat } from '@/lib/document/normalize-character-format';
import type { statusStats } from '@/lib/document/status-stats';
import { customStyleCssRules, type DocumentStyle } from '@/lib/document/styles';
import type { ViewSettings } from '@/lib/document/view';
import { clampZoom, HIGHLIGHT_COLOURS, ZOOM_MAX, ZOOM_MIN } from './wysiwyg-extensions';

interface WysiwygEditorBarsProps {
  pageSetup: PageSetup;
  onPageSetup: ((setup: PageSetup) => void) | undefined;
  documentTitle: string | undefined;
  customStyles: DocumentStyle[];
  effectiveStyles: DocumentStyle[];
  t: import('i18next').TFunction<'translation', undefined>;
  editor: Editor;
  findMode: DocumentFindMode | null;
  setFindMode: import('react').Dispatch<import('react').SetStateAction<DocumentFindMode | null>>;
  editingOpen: boolean;
  setEditingOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  dictateOpen: boolean;
  setDictateOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  editorPaneOpen: boolean;
  setEditorPaneOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  reviewTab: 'comments' | 'tracking' | 'thesaurus' | 'word-count' | null;
  setReviewTab: import('react').Dispatch<
    import('react').SetStateAction<'comments' | 'tracking' | 'thesaurus' | 'word-count' | null>
  >;
  insertOpen: boolean;
  setInsertOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  fieldsOpen: boolean;
  setFieldsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  contentControlsOpen: boolean;
  setContentControlsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  fieldsSettings: FieldsSettings;
  setFieldsSettings: import('react').Dispatch<import('react').SetStateAction<FieldsSettings>>;
  viewOpen: boolean;
  setViewOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  accessibilityOpen: boolean;
  setAccessibilityOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  printOpen: boolean;
  setPrintOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  shortcutsOpen: boolean;
  setShortcutsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  backstageOpen: boolean;
  setBackstageOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  extraBar: 'collaboration' | 'coreEditing' | 'formats' | 'macros' | 'verification' | null;
  setExtraBar: import('react').Dispatch<
    import('react').SetStateAction<
      'collaboration' | 'coreEditing' | 'formats' | 'macros' | 'verification' | null
    >
  >;
  openExtraBar: (id: string) => void;
  keytipsOpen: boolean;
  viewSettings: ViewSettings;
  setViewSettings: import('react').Dispatch<import('react').SetStateAction<ViewSettings>>;
  autoCorrectOptions: AutoCorrectOptions;
  setAutoCorrectOptions: import('react').Dispatch<
    import('react').SetStateAction<AutoCorrectOptions>
  >;
  userAutoText: Record<string, string>;
  setUserAutoText: import('react').Dispatch<import('react').SetStateAction<Record<string, string>>>;
  autoCorrectRef: import('react').RefObject<AutoCorrectOptions>;
  linksTab: DocumentLinksTab | null;
  setLinksTab: import('react').Dispatch<import('react').SetStateAction<DocumentLinksTab | null>>;
  shapesTab: 'shapes' | 'icons' | null;
  setShapesTab: import('react').Dispatch<import('react').SetStateAction<'shapes' | 'icons' | null>>;
  smartArtOpen: boolean;
  setSmartArtOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  chartOpen: boolean;
  setChartOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  drawOpen: boolean;
  setDrawOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  mailingsOpen: boolean;
  setMailingsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  headerFooterTab: HeaderFooterTab | null;
  setHeaderFooterTab: import('react').Dispatch<
    import('react').SetStateAction<HeaderFooterTab | null>
  >;
  textTab: DocumentTextTab | null;
  setTextTab: import('react').Dispatch<import('react').SetStateAction<DocumentTextTab | null>>;
  symbolsTab: DocumentSymbolsTab | null;
  setSymbolsTab: import('react').Dispatch<
    import('react').SetStateAction<DocumentSymbolsTab | null>
  >;
  layoutTab: LayoutTab | null;
  setLayoutTab: import('react').Dispatch<import('react').SetStateAction<LayoutTab | null>>;
  referencesTab: DocumentReferencesTab | null;
  setReferencesTab: import('react').Dispatch<
    import('react').SetStateAction<DocumentReferencesTab | null>
  >;
  designTab: DesignTab | null;
  setDesignTab: import('react').Dispatch<import('react').SetStateAction<DesignTab | null>>;
  toolBar:
    | 'highlight'
    | 'colour'
    | 'table'
    | 'zoom'
    | 'font'
    | 'character-layout'
    | 'picture'
    | null;
  setToolBar: import('react').Dispatch<
    import('react').SetStateAction<
      'highlight' | 'colour' | 'table' | 'zoom' | 'font' | 'character-layout' | 'picture' | null
    >
  >;
  customHighlight: string;
  setCustomHighlight: import('react').Dispatch<import('react').SetStateAction<string>>;
  customColour: string;
  setCustomColour: import('react').Dispatch<import('react').SetStateAction<string>>;
  customFamily: string;
  setCustomFamily: import('react').Dispatch<import('react').SetStateAction<string>>;
  rubyDraft: string;
  setRubyDraft: import('react').Dispatch<import('react').SetStateAction<string>>;
  fitDraft: string;
  setFitDraft: import('react').Dispatch<import('react').SetStateAction<string>>;
  customSize: string;
  setCustomSize: import('react').Dispatch<import('react').SetStateAction<string>>;
  zoom: number;
  setZoom: import('react').Dispatch<import('react').SetStateAction<number>>;
  runShortcut: (slug: string) => void;
  chain: () => ReturnType<ReturnType<Editor['chain']>['focus']>;
  viewStatus: ReturnType<typeof statusStats>;
}

export function WysiwygEditorBars({
  pageSetup,
  onPageSetup,
  documentTitle,
  customStyles,
  effectiveStyles,
  t,
  editor,
  findMode,
  setFindMode,
  editingOpen,
  setEditingOpen,
  dictateOpen,
  setDictateOpen,
  editorPaneOpen,
  setEditorPaneOpen,
  reviewTab,
  setReviewTab,
  insertOpen,
  setInsertOpen,
  fieldsOpen,
  setFieldsOpen,
  contentControlsOpen,
  setContentControlsOpen,
  fieldsSettings,
  setFieldsSettings,
  viewOpen,
  setViewOpen,
  accessibilityOpen,
  setAccessibilityOpen,
  printOpen,
  setPrintOpen,
  shortcutsOpen,
  setShortcutsOpen,
  backstageOpen,
  setBackstageOpen,
  extraBar,
  setExtraBar,
  openExtraBar,
  keytipsOpen,
  viewSettings,
  setViewSettings,
  autoCorrectOptions,
  setAutoCorrectOptions,
  userAutoText,
  setUserAutoText,
  autoCorrectRef,
  linksTab,
  setLinksTab,
  shapesTab,
  setShapesTab,
  smartArtOpen,
  setSmartArtOpen,
  chartOpen,
  setChartOpen,
  drawOpen,
  setDrawOpen,
  mailingsOpen,
  setMailingsOpen,
  headerFooterTab,
  setHeaderFooterTab,
  textTab,
  setTextTab,
  symbolsTab,
  setSymbolsTab,
  layoutTab,
  setLayoutTab,
  referencesTab,
  setReferencesTab,
  designTab,
  setDesignTab,
  toolBar,
  setToolBar,
  customHighlight,
  setCustomHighlight,
  customColour,
  setCustomColour,
  customFamily,
  setCustomFamily,
  rubyDraft,
  setRubyDraft,
  fitDraft,
  setFitDraft,
  customSize,
  setCustomSize,
  zoom,
  setZoom,
  runShortcut,
  chain,
  viewStatus,
}: WysiwygEditorBarsProps) {
  return (
    <>
      {linksTab && editor ? (
        <DocumentLinksBar
          key={linksTab}
          editor={editor}
          initialTab={linksTab}
          onClose={() => setLinksTab(null)}
        />
      ) : null}
      {editingOpen && editor ? (
        <DocumentEditingBar
          editor={editor}
          options={autoCorrectOptions}
          onOptions={(options) => {
            setAutoCorrectOptions(options);
            saveAutoCorrectOptions(options);
          }}
          userAutoText={userAutoText}
          onUserAutoText={(entries) => {
            setUserAutoText(entries);
            saveUserAutoText(entries);
          }}
          onAutoFormat={() => autoFormatDocument(editor, autoCorrectRef.current)}
          onClose={() => setEditingOpen(false)}
        />
      ) : null}
      {dictateOpen && editor ? (
        <DocumentDictateBar editor={editor} onClose={() => setDictateOpen(false)} />
      ) : null}
      {editorPaneOpen && editor ? (
        <DocumentEditorBar editor={editor} onClose={() => setEditorPaneOpen(false)} />
      ) : null}
      {reviewTab && editor ? (
        <DocumentReviewBar
          key={reviewTab}
          editor={editor}
          initialTab={reviewTab}
          onClose={() => setReviewTab(null)}
        />
      ) : null}
      {viewOpen && editor ? (
        <DocumentViewBar
          editor={editor}
          settings={viewSettings}
          onSettings={setViewSettings}
          zoom={zoom}
          onZoom={(value) => setZoom(clampZoom(value))}
          onClose={() => setViewOpen(false)}
        />
      ) : null}
      {accessibilityOpen && editor ? (
        <DocumentAccessibilityBar editor={editor} onClose={() => setAccessibilityOpen(false)} />
      ) : null}
      {printOpen && editor ? (
        <DocumentPrintBar
          editor={editor}
          pageSetup={pageSetup}
          pageCount={viewStatus.pages}
          currentPage={viewStatus.page}
          onClose={() => setPrintOpen(false)}
        />
      ) : null}
      {shortcutsOpen && editor ? (
        <DocumentShortcutsBar onRun={runShortcut} onClose={() => setShortcutsOpen(false)} />
      ) : null}
      {backstageOpen && editor ? (
        <DocumentBackstageBar
          editor={editor}
          onClose={() => setBackstageOpen(false)}
          onOpenBar={openExtraBar}
        />
      ) : null}
      {extraBar === 'collaboration' && editor ? (
        <DocumentCollaborationBar
          editor={editor}
          documentId={documentTitle ?? 'untitled'}
          onClose={() => setExtraBar(null)}
        />
      ) : null}
      {extraBar === 'coreEditing' && editor ? (
        <DocumentCoreEditingBar editor={editor} onClose={() => setExtraBar(null)} />
      ) : null}
      {extraBar === 'formats' && editor ? (
        <DocumentFormatsBar editor={editor} onClose={() => setExtraBar(null)} />
      ) : null}
      {extraBar === 'macros' && editor ? (
        <DocumentMacrosBar editor={editor} onClose={() => setExtraBar(null)} />
      ) : null}
      {extraBar === 'verification' ? (
        <DocumentVerificationBar onClose={() => setExtraBar(null)} />
      ) : null}
      {keytipsOpen ? (
        <div
          className="flex flex-wrap gap-1 border-b border-border px-3 py-1"
          role="toolbar"
          aria-label={t('document.shortcutsKeytips', 'Ribbon keytips')}
        >
          {SHORTCUT_CATEGORIES.map((category, index) => (
            <span key={category} className="rounded border border-border px-1 text-xs">
              <kbd className="font-semibold">
                {keytipsFor(SHORTCUT_CATEGORIES.map((value) => value))[index]}
              </kbd>{' '}
              {t(`document.shortcutCategory.${category}`, category)}
            </span>
          ))}
        </div>
      ) : null}
      {insertOpen && editor ? (
        <DocumentInsertBar editor={editor} onClose={() => setInsertOpen(false)} />
      ) : null}
      {fieldsOpen && editor ? (
        <DocumentFieldsBar
          editor={editor}
          settings={fieldsSettings}
          onSettings={setFieldsSettings}
          onClose={() => setFieldsOpen(false)}
        />
      ) : null}
      {contentControlsOpen && editor ? (
        <DocumentContentControlsBar editor={editor} onClose={() => setContentControlsOpen(false)} />
      ) : null}
      {effectiveStyles.length ? <style>{customStyleCssRules(effectiveStyles)}</style> : null}
      {findMode && editor ? (
        <DocumentFindBar
          editor={editor}
          mode={findMode}
          onModeChange={setFindMode}
          onClose={() => setFindMode(null)}
          customStyles={customStyles}
        />
      ) : null}
      {toolBar === 'highlight' ? (
        <div className="flex shrink-0 flex-wrap items-start gap-3 border-b border-border bg-(--shell-background) px-2 py-2">
          <div className="flex max-w-56 flex-wrap gap-1">
            {HIGHLIGHT_COLOURS.map(([name, colour]) => (
              <Button
                variant="outline"
                size="icon-xs"
                key={colour}
                type="button"
                aria-label={t(`document.highlightColour.${name}`, name)}
                className="size-6 cursor-pointer rounded-sm border border-border"
                style={{ background: colour }}
                onClick={() => {
                  chain().setHighlight({ color: colour }).run();
                  setToolBar(null);
                }}
              />
            ))}
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1 text-xs"
              onClick={() => {
                chain().unsetHighlight().run();
                setToolBar(null);
              }}
            >
              {t('document.noHighlight', 'No highlight')}
            </Button>
          </div>
          <HexColorPicker color={customHighlight} onChange={setCustomHighlight} />
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <span
                className="size-6 rounded-sm border border-border"
                style={{ background: customHighlight }}
              />
              <Input
                value={customHighlight}
                aria-label={t('document.customHighlight', 'Custom colour…')}
                className="h-7 w-24 font-mono text-xs"
                onChange={(event) => setCustomHighlight(event.target.value)}
              />
            </div>
            <Button
              size="sm"
              className="h-7 text-xs"
              disabled={!/^#[0-9a-f]{6}$/i.test(customHighlight)}
              onClick={() => {
                chain().setHighlight({ color: customHighlight.toLowerCase() }).run();
                setToolBar(null);
              }}
            >
              {t('document.apply', 'Apply')}
            </Button>
          </div>
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.close', 'Close')}
            onClick={() => setToolBar(null)}
          >
            <HoverAnimatedIcon icon={XIcon} className="size-4" />
          </Button>
        </div>
      ) : null}
      {toolBar === 'colour' ? (
        <div className="flex shrink-0 items-center gap-3 border-b border-border bg-(--shell-background) px-2 py-2">
          <HexColorPicker color={customColour} onChange={setCustomColour} />
          <div className="flex items-center gap-1">
            <span
              className="size-6 rounded-sm border border-border"
              style={{ background: customColour }}
            />
            <Input
              value={customColour}
              aria-label={t('document.customColour', 'Custom colour…')}
              className="h-7 w-24 font-mono text-xs"
              onChange={(event) => setCustomColour(event.target.value)}
            />
          </div>
          <Button
            size="sm"
            className="h-7 text-xs"
            disabled={!/^#[0-9a-f]{6}$/i.test(customColour)}
            onClick={() => {
              chain().setMark('textColour', { color: customColour.toLowerCase() }).run();
              setToolBar(null);
            }}
          >
            {t('document.apply', 'Apply')}
          </Button>
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.close', 'Close')}
            onClick={() => setToolBar(null)}
          >
            <HoverAnimatedIcon icon={XIcon} className="size-4" />
          </Button>
        </div>
      ) : null}
      {toolBar === 'font' ? (
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-(--shell-background) px-2">
          <Input
            value={customFamily}
            autoFocus
            placeholder={t('document.fontFamilyPlaceholder', 'Font family…')}
            aria-label={t('document.fontFamily', 'Font')}
            className="h-7 max-w-56 text-xs"
            onChange={(event) => setCustomFamily(event.target.value)}
          />
          <OptionalNumericInput
            id="document-custom-font-size"
            value={customSize ? Number(customSize) : null}
            min={1}
            max={1638}
            step={0.5}
            unit="pt"
            aria-label={t('document.fontSize', 'Font size')}
            className="h-7 w-20 text-xs"
            onChange={(next) => setCustomSize(next === null ? '' : String(next))}
          />
          <Button
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              const format = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
              const next = normalizeCharacterFormat({
                ...format,
                fontFamily: customFamily.trim() || null,
                fontSizePt: customSize ? Number(customSize) : null,
              });
              if (isEmptyCharacterFormat(next)) chain().unsetMark('characterFormat').run();
              else chain().setMark('characterFormat', next).run();
              setToolBar(null);
            }}
          >
            {t('document.apply', 'Apply')}
          </Button>
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.close', 'Close')}
            onClick={() => setToolBar(null)}
          >
            <HoverAnimatedIcon icon={XIcon} className="size-4" />
          </Button>
        </div>
      ) : null}
      {toolBar === 'character-layout' ? (
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-(--shell-background) px-2">
          <Input
            value={rubyDraft}
            autoFocus
            placeholder={t('document.phoneticGuidePlaceholder', 'Phonetic guide (ruby)…')}
            aria-label={t('document.phoneticGuide', 'Phonetic guide')}
            className="h-7 max-w-56 text-xs"
            onChange={(event) => setRubyDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setToolBar(null);
            }}
          />
          <OptionalNumericInput
            id="document-fit-text-width"
            value={fitDraft ? Number(fitDraft) : null}
            min={0.1}
            max={50}
            step={0.1}
            unit="cm"
            aria-label={t('document.fitTextWidth', 'Fit text width (cm)')}
            className="h-7 w-20 text-xs"
            onChange={(next) => setFitDraft(next === null ? '' : String(next))}
          />
          <Button
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              const format = normalizeCharacterFormat(editor.getAttributes('characterFormat'));
              const next = normalizeCharacterFormat({
                ...format,
                rubyText: rubyDraft.trim() || null,
                rubyAlign: rubyDraft.trim() ? (format.rubyAlign ?? 'center') : null,
                fitTextWidthCm: fitDraft ? Number(fitDraft) : null,
              });
              if (isEmptyCharacterFormat(next)) chain().unsetMark('characterFormat').run();
              else chain().setMark('characterFormat', next).run();
              setToolBar(null);
            }}
          >
            {t('document.apply', 'Apply')}
          </Button>
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.close', 'Close')}
            onClick={() => setToolBar(null)}
          >
            <HoverAnimatedIcon icon={XIcon} className="size-4" />
          </Button>
        </div>
      ) : null}
      {toolBar === 'table' && editor ? (
        <DocumentTableBar editor={editor} onClose={() => setToolBar(null)} />
      ) : null}
      {toolBar === 'picture' && editor ? (
        <DocumentPictureBar editor={editor} onClose={() => setToolBar(null)} />
      ) : null}
      {chartOpen && editor ? (
        <DocumentChartBar editor={editor} onClose={() => setChartOpen(false)} />
      ) : null}
      {designTab && onPageSetup ? (
        <DocumentDesignBar
          key={designTab}
          pageSetup={pageSetup}
          initialTab={designTab}
          onPageSetup={onPageSetup}
          onOpenHeaderFooter={() => {
            setDesignTab(null);
            setHeaderFooterTab('header');
          }}
          onClose={() => setDesignTab(null)}
        />
      ) : null}
      {headerFooterTab && onPageSetup ? (
        <DocumentHeaderFooterBar
          pageSetup={pageSetup}
          title={documentTitle ?? ''}
          initialTab={headerFooterTab}
          onPageSetup={onPageSetup}
          onClose={() => setHeaderFooterTab(null)}
        />
      ) : null}
      {layoutTab && editor && onPageSetup ? (
        <DocumentLayoutBar
          key={layoutTab}
          editor={editor}
          pageSetup={pageSetup}
          initialTab={layoutTab}
          onPageSetup={onPageSetup}
          onClose={() => setLayoutTab(null)}
        />
      ) : null}
      {smartArtOpen && editor ? (
        <DocumentSmartArtBar editor={editor} onClose={() => setSmartArtOpen(false)} />
      ) : null}
      {mailingsOpen && editor ? (
        <DocumentMailingsBar editor={editor} onClose={() => setMailingsOpen(false)} />
      ) : null}
      {drawOpen && editor ? (
        <DocumentDrawBar editor={editor} onClose={() => setDrawOpen(false)} />
      ) : null}
      {referencesTab && editor ? (
        <DocumentReferencesBar
          key={referencesTab}
          editor={editor}
          initialTab={referencesTab}
          onClose={() => setReferencesTab(null)}
        />
      ) : null}
      {symbolsTab && editor ? (
        <DocumentSymbolsBar
          key={symbolsTab}
          editor={editor}
          initialTab={symbolsTab}
          autoCorrectOptions={autoCorrectOptions}
          onAutoCorrectOptions={(options) => {
            setAutoCorrectOptions(options);
            saveAutoCorrectOptions(options);
          }}
          onClose={() => setSymbolsTab(null)}
        />
      ) : null}
      {shapesTab && editor ? (
        <DocumentShapesBar
          key={shapesTab}
          editor={editor}
          initialTab={shapesTab}
          onClose={() => setShapesTab(null)}
        />
      ) : null}
      {textTab && editor ? (
        <DocumentTextBar
          key={textTab}
          editor={editor}
          initialTab={textTab}
          documentTitle={documentTitle}
          onClose={() => setTextTab(null)}
        />
      ) : null}
      {toolBar === 'zoom' ? (
        <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-(--shell-background) px-2">
          <span className="text-xs text-muted-foreground">{ZOOM_MIN}%</span>
          <Slider
            className="w-56"
            min={ZOOM_MIN}
            max={ZOOM_MAX}
            step={5}
            value={[zoom]}
            aria-label={t('document.zoom', 'Zoom')}
            onValueChange={(value) =>
              setZoom(clampZoom(Array.isArray(value) ? (value[0] ?? 100) : value))
            }
          />
          <span className="text-xs text-muted-foreground">{ZOOM_MAX}%</span>
          <div className="flex items-center gap-0.5">
            <NumericInput
              id="document-zoom-percent"
              min={ZOOM_MIN}
              max={ZOOM_MAX}
              step={5}
              unit="%"
              value={zoom}
              aria-label={t('document.zoomPercent', 'Zoom percentage')}
              className="h-7 w-16 text-xs"
              onChange={(next) => setZoom(clampZoom(next))}
            />
          </div>
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setZoom(100)}>
            100%
          </Button>
          <span className="flex-1" />
          <Button
            size="sm"
            variant="ghost"
            className="size-7 p-0"
            aria-label={t('document.close', 'Close')}
            onClick={() => setToolBar(null)}
          >
            <HoverAnimatedIcon icon={XIcon} className="size-4" />
          </Button>
        </div>
      ) : null}
      {editor &&
      [
        'image',
        'documentShape',
        'documentDrawing',
        'documentChart',
        'documentSmartArt',
        'table',
      ].some((type) => editor.isActive(type)) ? (
        <div className="relative">
          <Button
            size="sm"
            variant="secondary"
            className="absolute end-3 top-2 z-10 h-6 px-2 text-xs shadow"
            onClick={() => setLayoutTab('arrange')}
          >
            {t('document.arrangeLayoutOptions', 'Layout Options')}
          </Button>
        </div>
      ) : null}
    </>
  );
}
