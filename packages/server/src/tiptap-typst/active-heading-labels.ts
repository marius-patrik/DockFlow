/**
 * Heading label slugs for the current synchronous serialize pass:
 * every heading emits a `<slug>` Typst label so place hyperlinks and
 * cross-references (`#link(<slug>)`) resolve in PDF. Slugs dedupe in
 * document order, matching `collectHeadings` in the links engine.
 * Same module-slot pattern as active-catalogue (synchronous pass).
 */
export const seenState: { current: Map<string, number> } = { current: new Map() };
