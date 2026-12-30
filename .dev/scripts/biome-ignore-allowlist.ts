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
 * exact file + rule + reason; .dev/scripts/ratchets.ts fails on any
 * suppression not listed here and on any stale entry listed here
 * but no longer present. Adding an entry is a deliberate, reviewed
 * act with a reason — never a count baseline.
 */
export interface BiomeIgnoreEntry {
  file: string;
  rule: string;
  reason: string;
  /** Identical file+rule+reason suppressions, counted once here. */
  count?: number;
}

export const BIOME_IGNORE_ALLOWLIST: BiomeIgnoreEntry[] = [
  {
    file: 'packages/client/src/lib/plugins.generated.client.ts',
    rule: 'format',
    reason: 'generated file, one entry per block',
  },
  {
    file: 'packages/client/src/colour-vision.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'explicit accessibility choice must win over inline profile theme vars while on',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: "must override Dockview's inline host geometry sync",
    count: 4,
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat the size-8! collapsed utility in ui/sidebar',
    count: 4,
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'shell spacing geometry; no cascade conflict with earlier rules',
    count: 5,
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'custom properties only, no cascade conflict with generated theme defaults',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'padding only; the earlier higher-specificity tab rule sets display',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'mutually exclusive tab styles / theme roots; no cascade conflict',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'pill container rule later in file wins for pill style',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'tab-style rules are mutually exclusive via html[data-tab-style]; no cascade conflict',
    count: 5,
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: "Dockview's own focus outline is !important",
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'mutually exclusive tab-style/secondary-location selectors; no cascade conflict',
    count: 5,
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'mutually exclusive tab-style selectors; no cascade conflict',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'geometry only; earlier tab rule sets display',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'width only; height rule above is for horizontal headers',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'border colour only, geometry set above',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'control buttons, not tabs; no cascade conflict',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'background only; earlier higher-specificity rules set tab colours',
    count: 2,
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'main grid only; floating grid-view rule above is a disjoint subtree',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason: 'edge selector is mutually exclusive with the main-grid leaf selector above it',
    count: 3,
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason:
      'highlight styles are mutually exclusive via html[data-highlight-style]; no cascade conflict',
    count: 2,
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/style/noDescendingSpecificity',
    reason:
      'tab/highlight styles are mutually exclusive via html dataset attrs; no cascade conflict',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'highlight :is() list sets box-shadow none at higher specificity',
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'must beat every utility/vendor duration',
    count: 8,
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'progress signal stays readable',
    count: 4,
  },
  {
    file: 'packages/client/src/index.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'drag state must beat material surfaces',
  },
  {
    file: 'packages/client/src/scrollbars.css',
    rule: 'lint/complexity/noImportantStyles',
    reason: 'beats reduced-motion duration collapse',
    count: 2,
  },
  {
    file: 'packages/client/src/theme-defaults.generated.css',
    rule: 'format',
    reason: 'generated file, one declaration per line',
  },
];
