import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import { collectNodes } from './collect-nodes';
import { defaultSaveOptions } from './default-save-options';
import type { DocumentSession, SaveOptions, SavePlan } from './lifecycle';
import { clamp } from './lifecycle-clamp';
import type { VectorDocument } from './model';
import { saveFilename } from './save-filename';

export function planSave(
  doc: VectorDocument,
  session: DocumentSession,
  mode: 'save' | 'save-as' | 'save-copy',
  options: PartialUndefined<SaveOptions> = {},
  newName?: string,
): SavePlan {
  const merged = { ...defaultSaveOptions(session.format), ...omitUndefined(options) };
  merged.fontSubsetThreshold = clamp(merged.fontSubsetThreshold, 0, 100);
  const name = newName?.slice(0, 200) || session.name || doc.name;
  const notes: string[] = [];
  if (merged.format === 'ai' || merged.format === 'ait') {
    notes.push(
      merged.pdfCompatible
        ? 'PDF-compatible content included: other apps can place the file; size grows by the PDF stream.'
        : 'No PDF-compatible content: smaller file; other apps cannot place it and previews are unavailable.',
    );
  }
  if (merged.embedIccProfile)
    notes.push(
      `ICC profile embedded (${doc.colorMode === 'cmyk' ? 'Coated FOGRA39' : 'sRGB IEC61966-2.1'}).`,
    );
  const linked = collectNodes(doc).filter((n) => n.kind === 'image' && !n.embedded);
  if (merged.includeLinkedFiles && linked.length)
    notes.push(`${linked.length} linked file(s) embedded in the saved copy.`);
  else if (linked.length)
    notes.push(`${linked.length} linked file(s) stay external; relink on open if moved.`);
  notes.push(
    merged.fontSubsetThreshold >= 100
      ? 'Fonts subset to used glyphs.'
      : `Fonts subset only when under ${merged.fontSubsetThreshold}% of glyphs are used; otherwise embedded whole.`,
  );
  const baseBytes = JSON.stringify(doc).length;
  const estimatedBytes = Math.round(
    baseBytes *
      (merged.pdfCompatible && (merged.format === 'ai' || merged.format === 'ait') ? 1.6 : 1) +
      (merged.embedIccProfile ? 4096 : 0),
  );
  const action: SavePlan['action'] =
    session.readOnly && mode === 'save'
      ? 'refused-read-only'
      : mode === 'save' && session.documentId !== null && !session.isCopy
        ? 'update'
        : mode === 'save-copy'
          ? 'download'
          : 'create';
  return {
    action,
    filename: saveFilename(name, merged.format),
    options: merged,
    notes,
    estimatedBytes,
  };
}
