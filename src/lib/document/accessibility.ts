/**
 * Accessibility engine (Word parity §17): checker (errors/warnings/
 * tips with fix guidance), alt-text model over every object kind,
 * heading structure, reading order, table-header designation,
 * document title/language metadata, tagged-PDF structure manifest,
 * caption-track validation, screen-reader announcements and the
 * check-on-save/export gate. Pure and server-usable; contract
 * docs/plans/document-accessibility.md.
 */

/** Split into declaration parts under ./accessibility/ so no single file is a god-file. */
export {
  A11Y_RULES,
  A11Y_LANGUAGES,
  isValidLanguageTag,
  normalizeA11yMetadata,
  normalizeA11ySettings,
  nodeText,
  normalizeAltText,
  collectAltTextTargets,
  applyAltText,
  generateAltDescription,
  contrastRatio,
  headingTree,
} from './accessibility/part-01';
export type {
  A11ySeverity,
  A11yRule,
  A11yMetadata,
  A11ySettings,
  AltTextKind,
  AltText,
  AltTextTarget,
  GeneratedAlt,
  HeadingEntry,
  ReadingOrderEntry,
} from './accessibility/part-01';
export {
  readingOrder,
  designateTableHeader,
  structureTree,
  parseWebVtt,
  validateCaptions,
  announcementFor,
  accessibilityGate,
  checkAccessibility,
  accessibilityCatalogue,
} from './accessibility/part-02';
export type {
  StructureNode,
  CaptionCue,
  AnnouncementEvent,
  A11yIssue,
  A11yReport,
} from './accessibility/part-02';
