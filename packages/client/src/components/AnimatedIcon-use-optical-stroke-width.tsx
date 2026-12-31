import { opticalIconStrokeWidth } from '@/lib/optical-icon-stroke';
import { useSetting } from '@/lib/use-setting';

/** Effective stroke: caller width or the icon-stroke setting, optically
 * adjusted for the rendered size token (UX §14). */
export function useOpticalStrokeWidth(
  strokeWidth: number | string | undefined,
  size: number | undefined,
  className: string | undefined,
): number | undefined {
  const setting = useSetting<number | undefined>('appearance.iconStrokeWidth');
  const base =
    strokeWidth ?? (typeof setting === 'number' && setting >= 0.5 && setting <= 4 ? setting : 2);
  return opticalIconStrokeWidth({ strokeWidth: base, size, className });
}
