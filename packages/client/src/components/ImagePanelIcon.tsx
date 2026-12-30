import { cn } from 'cn';
import { useEffect, useRef, useState } from 'react';
import type { IconProps } from '@/components/AnimatedIcon';
import { useIconAnimationEnabled } from '@/components/use-icon-animation-enabled';
import { iconSizeTokenClass } from '@/lib/icon-size-token-class';

/**
 * Image panel glyph: picture frame with sun + mountain (lucide `image`
 * geometry). lucide-animated has no Image icon, so this is a custom
 * animated-compatible equivalent: on hover/focus of the nearest
 * interactive ancestor the sun rises and the mountain ridge draws in,
 * matching the lucide-animated trigger behaviour in AnimatedIcon.tsx.
 * Honours appearance.animateIcons / motion / reduced-motion via
 * useIconAnimationEnabled.
 */
const TRIGGER_SELECTOR =
  'button, a, [role="button"], [role="menuitem"], [role="option"], [role="tab"], .group, [data-icon-hover]';
const SIZE_CLASS = /(?:^|[\s:])(?:size-|[hw]-)/;

export function ImagePanelIcon({
  size,
  className,
  strokeWidth,
  style,
  animateOnHover = true,
  ...rest
}: IconProps) {
  const enabled = useIconAnimationEnabled() && animateOnHover;
  const [active, setActive] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const root = rootRef.current;
    if (!root) return;
    const trigger = root.closest(TRIGGER_SELECTOR) ?? root;
    const start = () => setActive(true);
    const stop = () => setActive(false);
    trigger.addEventListener('mouseenter', start);
    trigger.addEventListener('mouseleave', stop);
    trigger.addEventListener('focusin', start);
    trigger.addEventListener('focusout', stop);
    if (trigger.matches(':hover')) start();
    return () => {
      trigger.removeEventListener('mouseenter', start);
      trigger.removeEventListener('mouseleave', stop);
      trigger.removeEventListener('focusin', start);
      trigger.removeEventListener('focusout', stop);
    };
  }, [enabled]);

  const sizedByClass = className !== undefined && SIZE_CLASS.test(className);
  return (
    <span
      ref={rootRef}
      data-icon=""
      aria-hidden={rest['aria-hidden'] ?? true}
      style={style}
      className={cn(
        'inline-flex shrink-0 items-center justify-center [&_svg]:size-full!',
        !sizedByClass && iconSizeTokenClass(size),
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth ?? 2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="9" cy={active ? 7.5 : 9} r="2" style={{ transition: 'cy 300ms ease' }} />
        <path
          d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"
          strokeDasharray="24"
          strokeDashoffset={active ? 0 : 6}
          style={{ transition: 'stroke-dashoffset 400ms ease' }}
        />
      </svg>
    </span>
  );
}
