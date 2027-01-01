import { cn } from 'cn';
import { type ComponentType, useEffect, useRef } from 'react';
import { iconSizeTokenClass } from '@/lib/icon-size-token-class';
import { iconStrokeStyle } from '@/lib/icon-stroke-style';
import {
  type AnimatedIconHandle,
  type IconProps,
  type RawAnimatedIcon,
  SIZE_CLASS,
  TRIGGER_SELECTOR,
} from './AnimatedIcon';
import { useOpticalStrokeWidth } from './AnimatedIcon-use-optical-stroke-width';
import { useIconAnimationEnabled } from './use-icon-animation-enabled';

export function animatedIcon(Icon: RawAnimatedIcon, displayName: string): ComponentType<IconProps> {
  function AnimatedIcon({
    size,
    className,
    strokeWidth,
    animateOnHover = true,
    ...rest
  }: IconProps) {
    const enabled = useIconAnimationEnabled() && animateOnHover;
    const effectiveStrokeWidth = useOpticalStrokeWidth(strokeWidth, size, className);
    const rootRef = useRef<HTMLSpanElement>(null);
    const iconRef = useRef<AnimatedIconHandle>(null);

    useEffect(() => {
      if (!enabled) return;
      const root = rootRef.current;
      if (!root) return;
      // Nearest interactive ancestor wins; fall back to the icon itself.
      const trigger = root.closest(TRIGGER_SELECTOR) ?? root;
      const start = () => iconRef.current?.startAnimation();
      const stop = () => iconRef.current?.stopAnimation();
      trigger.addEventListener('mouseenter', start);
      trigger.addEventListener('mouseleave', stop);
      trigger.addEventListener('focusin', start);
      trigger.addEventListener('focusout', stop);
      // Mounted under an already-hovering cursor (menu opening): play now.
      if (trigger.matches(':hover')) start();
      return () => {
        trigger.removeEventListener('mouseenter', start);
        trigger.removeEventListener('mouseleave', stop);
        trigger.removeEventListener('focusin', start);
        trigger.removeEventListener('focusout', stop);
        if (root.isConnected) stop();
      };
    }, [enabled]);

    const sizedByClass = className !== undefined && SIZE_CLASS.test(className);
    const strokeStyle = iconStrokeStyle(effectiveStrokeWidth);
    // Numeric sizes bucket into the three shared tokens
    // (.agents/requirements/icon-size-tokens.md); a size class already buckets
    // through the index.css [data-icon] rules.
    return (
      <span
        ref={rootRef}
        data-icon=""
        aria-hidden={rest['aria-hidden'] ?? true}
        style={{ ...strokeStyle, ...rest.style }}
        className={cn(
          'inline-flex shrink-0 items-center justify-center [&_svg]:size-full!',
          strokeStyle && '[&_svg]:[stroke-width:var(--icon-stroke-width)]',
          !sizedByClass && iconSizeTokenClass(size),
          className,
        )}
      >
        {/* Own-hover is disabled by the ref handle; the ancestor listeners
            above are the only trigger, so `animateOnHover` stays off here. */}
        <Icon ref={iconRef} size={size ?? 24} animateOnHover={false} className="contents" />
      </span>
    );
  }
  AnimatedIcon.displayName = displayName;
  return AnimatedIcon;
}
