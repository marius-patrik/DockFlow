/**
 * Accessibility engine (Word parity §17): checker (errors/warnings/
 * tips with fix guidance), alt-text model over every object kind,
 * heading structure, reading order, table-header designation,
 * document title/language metadata, tagged-PDF structure manifest,
 * caption-track validation, screen-reader announcements and the
 * check-on-save/export gate. Pure and server-usable; contract
 * .agents/notes/requirements/document-accessibility.md.
 */

export { accessibilityCatalogue } from './accessibility/accessibility-catalogue';
export { accessibilityGate } from './accessibility/accessibility-gate';
export type {
  A11yMetadata,
  A11ySettings,
  HeadingEntry,
} from './accessibility/accessibility-model';
/** Split into declaration parts under ./accessibility/ so no single file is a god-file. */
export { A11Y_LANGUAGES } from './accessibility/accessibility-model';
export { announcementFor } from './accessibility/announcement-for';
export { applyAltText } from './accessibility/apply-alt-text';
export { checkAccessibility } from './accessibility/check-accessibility';
export { collectAltTextTargets } from './accessibility/collect-alt-text-targets';
export { contrastRatio } from './accessibility/contrast-ratio';
export { designateTableHeader } from './accessibility/designate-table-header';
export { generateAltDescription } from './accessibility/generate-alt-description';
export { headingTree } from './accessibility/heading-tree';
export { isValidLanguageTag } from './accessibility/is-valid-language-tag';
export { normalizeA11yMetadata } from './accessibility/normalize-a11y-metadata';
export { normalizeA11ySettings } from './accessibility/normalize-a11y-settings';
export { parseWebVtt } from './accessibility/parse-web-vtt';
export { readingOrder } from './accessibility/reading-order';
export { structureTree } from './accessibility/structure-tree';
export { validateCaptions } from './accessibility/validate-captions';
