import { type FieldContext, updateAllFields } from './fields';
import { normalizePrintSettings } from './normalize-print-settings';
import type { DocNode, PrintPreparation } from './printing';

/**
 * Prepare the document for printing: update fields (and linked
 * data fields) before printing when requested, strip hidden-text
 * runs unless printing hidden text. Markup/background inclusion is
 * reported for the renderer.
 */
export function prepareDocForPrint(
  doc: unknown,
  rawSettings: unknown,
  fieldContext: FieldContext = {},
): PrintPreparation {
  const settings = normalizePrintSettings(rawSettings);
  let prepared: unknown = JSON.parse(JSON.stringify(doc ?? { type: 'doc', content: [] }));
  let fieldsUpdated = 0;
  let linkedDataUpdated = 0;
  if (settings.updateFields || settings.updateLinkedData) {
    const { doc: updated, report } = updateAllFields(prepared, fieldContext);
    prepared = updated;
    fieldsUpdated = settings.updateFields ? report.length : 0;
    linkedDataUpdated = settings.updateLinkedData
      ? report.filter((entry) =>
          /LINK|INCLUDETEXT|INCLUDEPICTURE|DATABASE/i.test(entry.instruction ?? ''),
        ).length
      : 0;
  }
  let hiddenRunsRemoved = 0;
  if (!settings.printHiddenText) {
    const strip = (node: DocNode): DocNode => ({
      ...node,
      content: (node.content ?? [])
        .filter((child) => {
          const hidden = (child.marks ?? []).some((mark) => mark.type === 'hiddenText');
          if (hidden) hiddenRunsRemoved += 1;
          return !hidden;
        })
        .map(strip),
    });
    prepared = strip(prepared as DocNode);
  }
  return {
    doc: prepared,
    fieldsUpdated,
    linkedDataUpdated,
    hiddenRunsRemoved,
    includeMarkup: settings.printMarkup,
    includeBackground: settings.printBackground,
  };
}
