import { cn } from 'cn';
import type { SimpleIcon } from '@/lib/brand-icons';
import { legibleIconColour } from '@/lib/icon-pack/legible-icon-colour';
import { iconSizeTokenClass } from '@/lib/icon-size-token-class';

export function BrandIcon({
  icon,
  className,
  color,
  size,
}: {
  icon: SimpleIcon;
  className?: string | undefined;
  color?: string | undefined;
  size?: number | undefined;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      data-icon=""
      className={cn(
        'shrink-0',
        !/(?:^|[\s:])(?:size-|[hw]-)/.test(className ?? '') && iconSizeTokenClass(size),
        className,
      )}
      style={{ fill: color ?? legibleIconColour(icon.hex) }}
      aria-hidden="true"
    >
      <title>{icon.title}</title>
      <path d={icon.path} />
    </svg>
  );
}
