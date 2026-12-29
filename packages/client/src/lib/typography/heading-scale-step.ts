/**
 * One heading scale for every prose surface (UX checklist §5, TODO
 * row 41): Chat markdown, Settings section legends and Document
 * headings all read these steps instead of ad-hoc size classes.
 * `packages/client/src/ux-foundations.css` mirrors the values as `--heading-*`
 * vars; the unit test keeps the two in step.
 */
export interface HeadingScaleStep {
  level: number;
  /** Font size in rem at the default density. */
  sizeRem: number;
  weight: number;
  lineHeight: number;
  /** Letter-spacing in em; larger steps track tighter. */
  trackingEm: number;
  /** Small caps are defined only at the last step of the scale. */
  smallCaps: boolean;
}

const STEPS: readonly HeadingScaleStep[] = [
  { level: 1, sizeRem: 1.25, weight: 600, lineHeight: 1.3, trackingEm: -0.02, smallCaps: false },
  { level: 2, sizeRem: 1.125, weight: 600, lineHeight: 1.35, trackingEm: -0.015, smallCaps: false },
  { level: 3, sizeRem: 1, weight: 600, lineHeight: 1.4, trackingEm: -0.01, smallCaps: false },
  { level: 4, sizeRem: 0.875, weight: 600, lineHeight: 1.45, trackingEm: 0, smallCaps: false },
  { level: 5, sizeRem: 0.875, weight: 600, lineHeight: 1.45, trackingEm: 0, smallCaps: false },
  { level: 6, sizeRem: 0.75, weight: 600, lineHeight: 1.5, trackingEm: 0.04, smallCaps: true },
];

/** Resolve a heading level (1–6) to its scale step; junk clamps. */
export function headingScaleStep(level: number): HeadingScaleStep {
  const clamped = Number.isFinite(level) ? Math.min(6, Math.max(1, Math.round(level))) : 3;
  return STEPS[clamped - 1] as HeadingScaleStep;
}
