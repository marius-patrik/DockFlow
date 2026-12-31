/** Autoplay fires only on automatic queue end with repeat off. */
export function autoplayPlan(options: {
  enabled: boolean;
  repeat: 'off' | 'all' | 'one';
  auto: boolean;
  queueLength: number;
}): boolean {
  return options.enabled && options.auto && options.repeat === 'off' && options.queueLength > 0;
}
