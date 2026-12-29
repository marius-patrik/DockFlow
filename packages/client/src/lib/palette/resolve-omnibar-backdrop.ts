/**
 * Command-palette backdrop from the general.omnibarBackdrop* settings.
 * The default `theme` style follows the shared `--overlay-blur` token
 * (the same token dialog/sheet/alert overlays consume), so material
 * presets and profiles express palette blur as theme data — e.g. the
 * Windows profile's mica overlay blur — with no profile branch.
 * Explicit styles keep their meaning: `none` is no blur, `blur` and
 * `frosted` use the configured amount as-is, `color` is a flat tint.
 */
export function resolveOmnibarBackdrop(input: {
  style: unknown;
  blur: unknown;
  color: unknown;
  opacity: unknown;
}): { background: string; filter: string } {
  const blurPx = typeof input.blur === 'number' && Number.isFinite(input.blur) ? input.blur : 12;
  const clampedBlur = Math.min(40, Math.max(0, blurPx));
  const color = typeof input.color === 'string' && input.color ? input.color : '#000000';
  const opacity =
    typeof input.opacity === 'number' && Number.isFinite(input.opacity) ? input.opacity : 45;
  const clampedOpacity = Math.min(100, Math.max(0, opacity));
  const tint = `color-mix(in oklch, ${color} ${clampedOpacity}%, transparent)`;
  switch (input.style) {
    case 'none':
      return { background: 'var(--overlay)', filter: 'none' };
    case 'blur':
      return { background: 'var(--overlay)', filter: `blur(${clampedBlur}px)` };
    case 'frosted':
      return {
        background: tint,
        filter: `blur(${clampedBlur}px) saturate(160%) brightness(1.05)`,
      };
    case 'color':
      return { background: tint, filter: 'none' };
    default:
      return {
        background: 'var(--overlay)',
        filter: 'blur(var(--overlay-blur)) saturate(var(--material-saturation, 1))',
      };
  }
}
