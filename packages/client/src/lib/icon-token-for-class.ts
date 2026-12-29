import { type IconSizeToken, iconSizeToken } from './icon-size-token';

/** Which of the three shared size tokens a className/size pair renders
 * at, mirroring the bucketing rules in index.css: explicit token
 * classes pass through, legacy size-* steps bucket (<=3.5 small,
 * 4 base, above large), and no size class falls back to `size`. */
export function iconTokenForClass(
  className: string | undefined,
  size: number | undefined,
): IconSizeToken {
  if (className) {
    if (/(?:^|[\s:])size-\(--icon-size-sm\)/.test(className)) return 'sm';
    if (/(?:^|[\s:])size-\(--icon-size-lg\)/.test(className)) return 'lg';
    if (/(?:^|[\s:])size-\(--icon-size\)/.test(className)) return 'base';
    const step = /(?:^|[\s:])size-(\d+(?:\.\d+)?)(?=$|[\s])/.exec(className);
    if (step) {
      const value = Number(step[1]);
      if (value <= 3.5) return 'sm';
      if (value === 4) return 'base';
      return 'lg';
    }
  }
  return iconSizeToken(size);
}
