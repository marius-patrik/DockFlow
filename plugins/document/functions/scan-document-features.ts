import { FIDELITY_FEATURES, type FidelityFeature } from './file-formats';

/** Scan a Tiptap/ProseMirror JSON tree for fidelity-relevant features. */
export function scanDocumentFeatures(node: unknown): FidelityFeature[] {
  const found = new Set<FidelityFeature>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    const record = value as Record<string, unknown>;
    const type = typeof record.type === 'string' ? record.type : '';
    if (type === 'table') found.add('tables');
    if (type === 'image' || type === 'picture') found.add('pictures');
    if (type.includes('equation')) found.add('equations');
    if (type.includes('field')) found.add('fields');
    if (type.includes('footnote') || type.includes('endnote')) found.add('footnotes');
    if (type.includes('comment')) found.add('comments');
    if (type.includes('shape') || type.includes('textbox') || type.includes('drawing'))
      found.add('shapes');
    if (type.includes('chart') || type.includes('smartart') || type.includes('ole'))
      found.add('embeddedObjects');
    if (type.includes('section')) found.add('sections');
    if (type.includes('bookmark')) found.add('bookmarks');
    if (type.includes('citation') || type.includes('bibliography')) found.add('citations');
    if (type.includes('contentControl') || type.includes('formField')) found.add('contentControls');
    if (type === 'heading') found.add('styles');
    if (type === 'bulletList' || type === 'orderedList' || type === 'listItem')
      found.add('numbering');
    const marks = record.marks;
    if (Array.isArray(marks)) {
      for (const mark of marks) {
        const markType = (mark as Record<string, unknown>)?.type;
        if (markType === 'insertion' || markType === 'deletion' || markType === 'trackChange') {
          found.add('trackChanges');
        }
        if (markType === 'link') found.add('bookmarks');
        if (typeof markType === 'string' && markType.length > 0) found.add('charParaFormatting');
      }
    }
    for (const child of Object.values(record)) visit(child);
  };
  visit(node);
  return FIDELITY_FEATURES.filter((feature) => found.has(feature));
}
