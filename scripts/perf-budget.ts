/**
 * Single perf budget source (IMPROVEMENTS P0 #3). AGENTS.md and PRD
 * point here; `bun run verify` enforces these numbers. Initial =
 * scripts/styles referenced by dist/index.html (non-async chunks).
 * Raise a number only with a recorded reason in AGENTS.md.
 */
export const PERF_BUDGET = {
  initialJsBytes: 2_600_000,
  initialJsGzipBytes: 700_000,
  initialCssBytes: 550_000,
  initialCssGzipBytes: 80_000,
  /** Interaction latency budgets (ms to paint), measured by
   * scripts/latency-check.ts in verify's headless section. */
  latencyMs: {
    paletteKeystroke: 50,
    tabSwitch: 50,
    panelOpen: 100,
    shellInteractive: 2000,
  },
  /** Shell interactive budget (ms, navigation → DOMContentLoaded),
   * measured by scripts/latency-check.ts beside interaction latency. */
  shellInteractiveMs: 2000,
  /** Frame-gap budget (ms between rAF paints) while the latency
   * sequence drives the client — load under normal use, TODO row 11.
   * Same number as panelOpen: a frame slower than opening a panel
   * is lag the user feels. */
  frameGapMs: 100,
  /** Cumulative Layout Shift budget across the latency sequence
   * (shell load + panel opens + tab switches) — no layout shift,
   * UX checklist §10 / TODO row 45. 0.1 is the web-vitals "good"
   * threshold; input-caused shifts are excluded by the verdict. */
  cls: 0.1,
  /**
   * Heavy-editor code signatures that must stay in async chunks.
   * Code identifiers, not package/theme-var names — 'mermaid' and
   * 'scramjet' appear in the shell as strings (panel ids, SW paths)
   * and are deliberately not signatures.
   */
  heavyEditorSignatures: ['MonacoEnvironment', 'ProseMirror', 'pdfjs-dist'],
} as const;
