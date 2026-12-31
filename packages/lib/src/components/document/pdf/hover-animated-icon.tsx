import type { RawIcon } from '@dockflow/lib/components/document/pdf/animated-icon';
import { wrappedAnimatedIcon } from '@dockflow/lib/components/document/pdf/wrapped-animated-icon';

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
