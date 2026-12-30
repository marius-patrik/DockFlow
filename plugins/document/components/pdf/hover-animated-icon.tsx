import type { RawIcon } from './animated-icon';
import { wrappedAnimatedIcon } from './wrapped-animated-icon';

export function HoverAnimatedIcon({
  icon,
  size = 16,
  className,
}: {
  icon: RawIcon;
  size?: number;
  className?: string;
}) {
  const Icon = wrappedAnimatedIcon(icon);
  return <Icon size={size} {...(className !== undefined ? { className } : {})} />;
}
