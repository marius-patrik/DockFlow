/**
 * Named, justified biome-ignore suppressions (PLAN TODO row 47, done
 * 2026-12-29: TS/TSX suppressions driven 86 to zero; the CSS
 * suppressions below are the named justified remainder — cascade
 * overrides where !important / descending specificity is the
 * mechanism, each with its reason inline).
 *
 * Inline suppression is line-precise, which beats a whole-file
 * biome.json override that would silently allow future violations
 * in the same file. Every remaining suppression is listed here by
 * exact file + rule + reason; scripts/ratchets.ts fails on any
 * suppression not listed here and on any stale entry listed here
 * but no longer present. Adding an entry is a deliberate, reviewed
 * act with a reason — never a count baseline.
 */
export interface BiomeIgnoreEntry {
  file: string;
  rule: string;
  reason: string;
}

export const BIOME_IGNORE_ALLOWLIST: BiomeIgnoreEntry[] = [
  {
    file: 'src/colour-vision.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'explicit accessibility choice must win over inline profile theme vars while on',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: "must override Dockview's inline host geometry sync",
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: "must override Dockview's inline host geometry sync",
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: "must override Dockview's inline host geometry sync",
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: "must override Dockview's inline host geometry sync",
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat the size-8! collapsed utility in ui/sidebar',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat the size-8! collapsed utility in ui/sidebar',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat the size-8! collapsed utility in ui/sidebar',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat the size-8! collapsed utility in ui/sidebar',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'shell spacing geometry; no cascade conflict with earlier rules',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'shell spacing geometry; no cascade conflict with earlier rules',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'shell spacing geometry; no cascade conflict with earlier rules',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'custom properties only, no cascade conflict with generated theme defaults',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'padding only; the earlier higher-specificity tab rule sets display',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'mutually exclusive tab styles / theme roots; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'pill container rule later in file wins for pill style',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'tab-style rules are mutually exclusive via html[data-tab-style]; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: "Dockview's own focus outline is !important",
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'tab-style rules are mutually exclusive via html[data-tab-style]; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'tab-style rules are mutually exclusive via html[data-tab-style]; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'mutually exclusive tab-style/secondary-location selectors; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'mutually exclusive tab-style selectors; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'tab-style rules are mutually exclusive via html[data-tab-style]; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'mutually exclusive tab-style/secondary-location selectors; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'mutually exclusive tab-style/secondary-location selectors; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'mutually exclusive tab-style/secondary-location selectors; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'shell spacing geometry; no cascade conflict with earlier rules',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'geometry only; earlier tab rule sets display',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'shell spacing geometry; no cascade conflict with earlier rules',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'width only; height rule above is for horizontal headers',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'border colour only, geometry set above',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'control buttons, not tabs; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'mutually exclusive tab-style/secondary-location selectors; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'tab-style rules are mutually exclusive via html[data-tab-style]; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'background only; earlier higher-specificity rules set tab colours',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'background only; earlier higher-specificity rules set tab colours',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'main grid only; floating grid-view rule above is a disjoint subtree',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'edge selector is mutually exclusive with the main-grid leaf selector above it',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'edge selector is mutually exclusive with the main-grid leaf selector above it',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'edge selector is mutually exclusive with the main-grid leaf selector above it',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason:
      'highlight styles are mutually exclusive via html[data-highlight-style]; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason:
      'highlight styles are mutually exclusive via html[data-highlight-style]; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason:
      'tab/highlight styles are mutually exclusive via html dataset attrs; no cascade conflict',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'highlight :is() list sets box-shadow none at higher specificity',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat every utility/vendor duration',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat every utility/vendor duration',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat every utility/vendor duration',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat every utility/vendor duration',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'progress signal stays readable',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'progress signal stays readable',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat every utility/vendor duration',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat every utility/vendor duration',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat every utility/vendor duration',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat every utility/vendor duration',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'progress signal stays readable',
  },
  {
    file: 'src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'progress signal stays readable',
  },
  {
    file: 'src/theme-defaults.generated.css',
    rule: 'format',
    reason: 'generated file, one declaration per line',
  },
];
