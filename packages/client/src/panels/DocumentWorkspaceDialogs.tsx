import { bytesToBase64 } from '@dockflow/plugin-document/functions/pdf';
import type { PDFDocumentProxy } from '@dockflow/plugin-document/functions/pdf-engine';
import { useState } from 'react';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { NumericInput } from '@/components/numeric-input';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import { bytesToBase64 } from '@/lib/bytes-to-base64';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import {
  applyMarginPreset,
  type DocumentComment,
  type DocumentMode,
  type DocumentPageSetup,
  type DocumentSource,
  documentExtension,
  isDocumentPath,
  MARGIN_PRESETS,
  type MarginPresetId,
  marginPresetFor,
  OPEN_DOCUMENT_EVENT,
  PAPER_SIZES,
  type PandocFormat,
  type PandocInputFormat,
  type PaperSizeId,
  pageMargins,
  pandocFormatForExtension,
  withPageMargins,
} from '@/lib/document';
import type { DocumentStyleSet } from '@/lib/document/style-sets/style-set-types';
import type { DocumentStyle } from '@/lib/document/styles';
import type { tiptapStatistics } from '@/lib/document/tiptap-statistics';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import type { PDFDocumentProxy } from '@/lib/pdf-engine';
import type { useTRPCClient } from '@/lib/trpc';
import type { SourceMode } from './DocumentPanel';

interface DocumentWorkspaceDialogsProps {
  onOpenSource: ((source: DocumentSource) => void) | undefined;
  t: import('i18next').TFunction<'translation', undefined>;
  client: ReturnType<typeof useTRPCClient>;
  mode: DocumentMode;
  pageSetup: DocumentPageSetup;
  pdfDoc: PDFDocumentProxy | null;
  pageSetupOpen: boolean;
  setPageSetupOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  wordCountOpen: boolean;
  setWordCountOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  saveAsOpen: boolean;
  setSaveAsOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  saveAsPath: string;
  setSaveAsPath: import('react').Dispatch<import('react').SetStateAction<string>>;
  stateRef: import('react').RefObject<{
    mode: DocumentMode;
    docJson: unknown;
    sources: Record<SourceMode, string>;
    pageSetup: DocumentPageSetup;
    comments: DocumentComment[];
    customStyles: DocumentStyle[];
    savedStyleSets: DocumentStyleSet[];
    activeStyleSetId: string | null;
    title: string;
  }>;
  pandoc: (
    from: PandocInputFormat,
    to: PandocFormat,
    input: string,
    inputBase64?: boolean,
    standalone?: boolean,
  ) => Promise<{ dataBase64?: string | null; text?: string | null }>;
  currentHtml: () => string;
  extractToDoc: () => Promise<unknown>;
  compileCurrentToPdf: () => Promise<Uint8Array>;
  statistics: ReturnType<typeof tiptapStatistics>;
  applyPageSetup: (setup: DocumentPageSetup) => void;
}

export function DocumentWorkspaceDialogs({
  onOpenSource,
  t,
  client,
  mode,
  pageSetup,
  pdfDoc,
  pageSetupOpen,
  setPageSetupOpen,
  wordCountOpen,
  setWordCountOpen,
  saveAsOpen,
  setSaveAsOpen,
  saveAsPath,
  setSaveAsPath,
  stateRef,
  pandoc,
  currentHtml,
  extractToDoc,
  compileCurrentToPdf,
  statistics,
  applyPageSetup,
}: DocumentWorkspaceDialogsProps) {
  const [saveAsSubmitted, setSaveAsSubmitted] = useState(false);
  const saveAsLabel = t('document.workspacePath', 'Workspace path');
  const saveAsErrorMessage = isDocumentPath(saveAsPath.trim())
    ? null
    : saveAsPath.trim()
      ? t('document.saveAsPathInvalid', {
          defaultValue:
            'Enter a workspace path ending in .md, .typ, .tex, .docx, .odt, .html, .txt or .pdf.',
        })
      : t('formFieldRequired');
  const saveAsErrors = saveAsSubmitted
    ? collectFormErrors([
        { fieldId: 'document-save-as', label: saveAsLabel, message: saveAsErrorMessage },
      ])
    : [];
  const saveAsError = saveAsErrors[0]?.message;
  const submitSaveAs = () => {
    const errors = collectFormErrors([
      { fieldId: 'document-save-as', label: saveAsLabel, message: saveAsErrorMessage },
    ]);
    if (errors.length > 0) {
      setSaveAsSubmitted(true);
      const first = firstFormErrorFieldId(errors);
      if (first) focusFormField(first);
      return;
    }
    setSaveAsSubmitted(false);
    const path = saveAsPath.trim();
    setSaveAsOpen(false);
    fireAndForget(
      'save document as',
      (async () => {
        try {
          const targetExt = documentExtension(path);
          if (targetExt === 'pdf') {
            await client.document.writeFile.mutate({
              path,
              dataBase64: bytesToBase64(await compileCurrentToPdf()),
            });
          } else {
            const format = pandocFormatForExtension(targetExt);
            const current = stateRef.current;
            const from: PandocInputFormat =
              current.mode === 'wysiwyg' ? 'html' : current.mode === 'pdf' ? 'typst' : current.mode;
            const input =
              current.mode === 'wysiwyg'
                ? currentHtml()
                : current.mode === 'pdf'
                  ? (
                      await client.document.typst.serialize.mutate({
                        doc: await extractToDoc(),
                      })
                    ).source
                  : current.sources[current.mode as SourceMode];
            if (!format || from === format) {
              await client.document.writeFile.mutate({ path, text: input });
            } else {
              const result = await pandoc(from, format, input, false, format === 'html');
              await client.document.writeFile.mutate({
                path,
                ...(result.dataBase64
                  ? { dataBase64: result.dataBase64 }
                  : { text: result.text ?? '' }),
              });
            }
          }
          toast.add({ title: t('document.saved', 'Saved'), description: path });
          if (onOpenSource) onOpenSource({ kind: 'path', path });
          else {
            window.dispatchEvent(new CustomEvent(OPEN_DOCUMENT_EVENT, { detail: { path } }));
          }
        } catch (error) {
          toast.add({
            title: t('document.saveFailed', 'Save failed'),
            description: error instanceof Error ? error.message : String(error),
          });
        }
      })(),
    );
  };
  return (
    <>
      <Dialog
        open={saveAsOpen}
        onOpenChange={(open) => {
          if (!open) setSaveAsSubmitted(false);
          setSaveAsOpen(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('document.saveAs', 'Save as…')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <FormErrorSummary errors={saveAsErrors} />
            <Label htmlFor="document-save-as">
              {saveAsLabel}
              <RequiredMark />
            </Label>
            <Input
              id="document-save-as"
              aria-required
              aria-invalid={saveAsError ? true : undefined}
              aria-describedby={saveAsError ? 'document-save-as-error' : 'document-save-as-hint'}
              value={saveAsPath}
              autoFocus
              placeholder="documents/report.md"
              onChange={(event) => setSaveAsPath(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitSaveAs();
              }}
            />
            {saveAsError ? (
              <p id="document-save-as-error" className="text-xs text-destructive">
                {saveAsError}
              </p>
            ) : null}
            <p id="document-save-as-hint" className="text-xs text-muted-foreground">
              {t(
                'document.saveAsHint',
                'Extension decides the format: .md, .typ, .tex, .docx, .odt, .html, .txt, .pdf.',
              )}
            </p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSaveAsOpen(false)}>
              {t('document.cancel', 'Cancel')}
            </Button>
            <Button onClick={submitSaveAs}>{t('document.save', 'Save')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={pageSetupOpen} onOpenChange={setPageSetupOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('document.pageSetupTitle', 'Page setup')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="document-paper-size">{t('document.paper', 'Paper size')}</Label>
              <select
                id="document-paper-size"
                className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
                value={pageSetup.paper}
                onChange={(event) =>
                  applyPageSetup({ ...pageSetup, paper: event.target.value as PaperSizeId })
                }
              >
                {(Object.keys(PAPER_SIZES) as PaperSizeId[]).map((paper) => (
                  <option key={paper} value={paper}>
                    {PAPER_SIZES[paper].label} ({PAPER_SIZES[paper].widthCm} ×{' '}
                    {PAPER_SIZES[paper].heightCm} cm)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="document-margin-preset">
                {t('document.marginPreset', 'Margins preset')}
              </Label>
              <select
                id="document-margin-preset"
                className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
                value={marginPresetFor(pageSetup)}
                onChange={(event) => {
                  const preset = event.target.value as MarginPresetId | 'custom';
                  if (preset !== 'custom') {
                    applyPageSetup(applyMarginPreset(pageSetup, preset));
                  }
                }}
              >
                {(Object.keys(MARGIN_PRESETS) as MarginPresetId[]).map((preset) => (
                  <option key={preset} value={preset}>
                    {t(`document.marginPreset.${preset}`, MARGIN_PRESETS[preset].label)}
                  </option>
                ))}
                <option value="custom">{t('document.marginPreset.custom', 'Custom')}</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['topCm', t('document.marginTop', 'Top (cm)')],
                  ['bottomCm', t('document.marginBottom', 'Bottom (cm)')],
                  [
                    'leftCm',
                    pageSetup.mirroredMargins
                      ? t('document.marginInside', 'Inside (cm)')
                      : t('document.marginLeft', 'Left (cm)'),
                  ],
                  [
                    'rightCm',
                    pageSetup.mirroredMargins
                      ? t('document.marginOutside', 'Outside (cm)')
                      : t('document.marginRight', 'Right (cm)'),
                  ],
                ] as const
              ).map(([side, label]) => (
                <div key={side} className="grid gap-1">
                  <Label htmlFor={`document-margin-${side}`}>{label}</Label>
                  <NumericInput
                    id={`document-margin-${side}`}
                    min={0}
                    max={10}
                    step={0.1}
                    unit="cm"
                    value={pageMargins(pageSetup)[side]}
                    onChange={(value) =>
                      applyPageSetup(
                        withPageMargins(
                          pageSetup,
                          { ...pageMargins(pageSetup), [side]: value },
                          pageSetup.mirroredMargins ?? false,
                        ),
                      )
                    }
                  />
                </div>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={pageSetup.mirroredMargins ?? false}
                onChange={(event) =>
                  applyPageSetup(
                    withPageMargins(pageSetup, pageMargins(pageSetup), event.target.checked),
                  )
                }
              />
              {t('document.mirroredMargins', 'Mirrored margins (inside / outside)')}
            </label>
            <p className="text-xs text-muted-foreground">
              {t(
                'document.pageSetupHint',
                'Page setup drives the Typst template for PDF export and the editor page shape.',
              )}
            </p>
          </div>
          <DialogFooter>
            <Button onClick={() => setPageSetupOpen(false)}>{t('document.done', 'Done')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={wordCountOpen} onOpenChange={setWordCountOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('document.wordCountTitle', 'Word count')}</DialogTitle>
          </DialogHeader>
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1.5 text-sm">
            {mode === 'pdf' && pdfDoc ? (
              <>
                <dt className="text-muted-foreground">{t('document.pages', 'Pages')}</dt>
                <dd className="text-end tabular-nums">{pdfDoc.numPages}</dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">{t('document.words', 'Words')}</dt>
            <dd className="text-end tabular-nums">{statistics.words}</dd>
            <dt className="text-muted-foreground">
              {t('document.charactersWithSpaces', 'Characters (with spaces)')}
            </dt>
            <dd className="text-end tabular-nums">{statistics.characters}</dd>
            <dt className="text-muted-foreground">
              {t('document.charactersNoSpaces', 'Characters (no spaces)')}
            </dt>
            <dd className="text-end tabular-nums">{statistics.charactersNoSpaces}</dd>
            <dt className="text-muted-foreground">{t('document.paragraphs', 'Paragraphs')}</dt>
            <dd className="text-end tabular-nums">{statistics.paragraphs}</dd>
            <dt className="text-muted-foreground">{t('document.lines', 'Lines')}</dt>
            <dd className="text-end tabular-nums">{statistics.lines}</dd>
          </dl>
          <DialogFooter>
            <Button onClick={() => setWordCountOpen(false)}>{t('document.done', 'Done')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
