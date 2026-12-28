import { cn } from 'cn';
import { iconSizeTokenClass } from '@/lib/icon-size-token';

export function CustomSvgIcon({
  svg,
  size,
  className,
  color,
}: {
  svg: string;
  size?: number | undefined;
  className?: string | undefined;
  color?: string | undefined;
}) {
  return (
    <span
      aria-hidden="true"
      data-icon=""
      className={cn(
        'inline-flex shrink-0 [&_svg]:size-full!',
        !/(?:^|[\s:])(?:size-|[hw]-)/.test(className ?? '') && iconSizeTokenClass(size),
        className,
      )}
      style={{ color }}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized on upload/parse (sanitizeSvg)
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
