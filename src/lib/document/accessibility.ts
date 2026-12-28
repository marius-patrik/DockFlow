/**
 * Accessibility engine (Word parity §17): checker (errors/warnings/
 * tips with fix guidance), alt-text model over every object kind,
 * heading structure, reading order, table-header designation,
 * document title/language metadata, tagged-PDF structure manifest,
 * caption-track validation, screen-reader announcements and the
 * check-on-save/export gate. Pure and server-usable; contract
 * docs/plans/document-accessibility.md.
 */

export type {
  A11yMetadata,
  A11yRule,
  A11ySettings,
  A11ySeverity,
  AltText,
  AltTextKind,
  AltTextTarget,
  GeneratedAlt,
  HeadingEntry,
  ReadingOrderEntry,
} from './accessibility/part-01';
/** Split into declaration parts under ./accessibility/ so no single file is a god-file. */
export {
  A11Y_LANGUAGES,
  A11Y_RULES,
  applyAltText,
  collectAltTextTargets,
  contrastRatio,
  generateAltDescription,
  headingTree,
  isValidLanguageTag,
  nodeText,
  normalizeA11yMetadata,
  normalizeA11ySettings,
  normalizeAltText,
} from './accessibility/part-01';
export type {
  A11yIssue,
  A11yReport,
  AnnouncementEvent,
  CaptionCue,
  StructureNode,
} from './accessibility/part-02';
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
} from './accessibility/part-02';
