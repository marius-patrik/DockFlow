/**
 * Which scroll shadows a vertical scroll container shows (UX
 * checklist §6, TODO row 41): a fade at an edge exactly when more
 * content lies beyond it. Sub-pixel scroll positions within
 * `epsilon` of an edge count as at the edge, so fractional
 * device-pixel ratios never leave a phantom shadow.
 */
export interface ScrollShadow {
  top: boolean;
  bottom: boolean;
}

export function resolveScrollShadow(
  metrics: { scrollTop: number; clientHeight: number; scrollHeight: number },
  epsilon = 1,
): ScrollShadow {
  const { scrollTop, clientHeight, scrollHeight } = metrics;
  if (!(scrollHeight > clientHeight + epsilon)) return { top: false, bottom: false };
  return {
    top: scrollTop > epsilon,
    bottom: scrollTop + clientHeight < scrollHeight - epsilon,
  };
}
