/** The panel id behind a `panel:<id>` element id, else null. */
export function panelIdFromElementId(elementId: string): string | null {
  return elementId.startsWith('panel:') && elementId.length > 'panel:'.length
    ? elementId.slice('panel:'.length)
    : null;
}
