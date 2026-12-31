/**
 * Accessibility engine (Word parity §17): checker (errors/warnings/
 * tips with fix guidance), alt-text model over every object kind,
 * heading structure, reading order, table-header designation,
 * document title/language metadata, tagged-PDF structure manifest,
 * caption-track validation, screen-reader announcements and the
 * check-on-save/export gate. Pure and server-usable; contract
 * .agents/requirements/document-accessibility.md.
 */

export type {
  A11yMetadata,
  A11ySettings,
  HeadingEntry,
} from '@dockflow/plugin-document/functions/accessibility/part-01';
/** Split into declaration parts under ./accessibility/ so no single file is a god-file. */
export {
  A11Y_LANGUAGES,
  applyAltText,
  collectAltTextTargets,
  contrastRatio,
  generateAltDescription,
  headingTree,
  isValidLanguageTag,
  normalizeA11yMetadata,
  normalizeA11ySettings,
} from '@dockflow/plugin-document/functions/accessibility/part-01';

export {
  accessibilityCatalogue,
  accessibilityGate,
  announcementFor,
  checkAccessibility,
  designateTableHeader,
  parseWebVtt,
  readingOrder,
  structureTree,
  validateCaptions,
} from '@dockflow/plugin-document/functions/accessibility/part-02';
