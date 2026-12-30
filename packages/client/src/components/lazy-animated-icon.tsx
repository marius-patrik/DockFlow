import { cn } from 'cn';
import { type ComponentType, useEffect, useReducer } from 'react';
import { iconSizeTokenClass } from '@/lib/icon-size-token-class';
import {
  type IconProps,
  iconSetListeners,
  type RawAnimatedIcon,
  SIZE_CLASS,
  wrappedIconCache,
} from './AnimatedIcon';
import { useOpticalStrokeWidth } from './AnimatedIcon-use-optical-stroke-width';
import { animatedIcon } from './animated-icon';
import { useIconAnimationEnabled } from './use-icon-animation-enabled';

let loadedIconSet: ReadonlyMap<string, RawAnimatedIcon> | null = null;

let iconSetPromise: Promise<void> | null = null;

function ensureAnimatedIconSet(): void {
  if (loadedIconSet || iconSetPromise) return;
  iconSetPromise = import('./animated-icon-set')
    .then((mod) => {
      loadedIconSet = mod.ANIMATED_ICON_SET;
      for (const listener of iconSetListeners) listener();
    })
    .catch(() => {
      // Static glyphs remain; a later mount may retry.
      iconSetPromise = null;
    });
}

export function lazyAnimatedIcon(
  name: string,
  StaticIcon: ComponentType<IconProps>,
  displayName: string,
): ComponentType<IconProps> {
  function LazyAnimatedIcon(props: IconProps) {
    const enabled = useIconAnimationEnabled() && props.animateOnHover !== false;
    const effectiveStrokeWidth = useOpticalStrokeWidth(
      props.strokeWidth,
      props.size,
      props.className,
    );
    const [, forceRender] = useReducer((n: number) => n + 1, 0);
    useEffect(() => {
      if (!enabled || loadedIconSet) return;
      ensureAnimatedIconSet();
      iconSetListeners.add(forceRender);
      return () => {
        iconSetListeners.delete(forceRender);
      };
    }, [enabled]);
    const RawIcon = enabled ? loadedIconSet?.get(name) : undefined;
    if (RawIcon) {
      let Wrapped = wrappedIconCache.get(name);
      if (!Wrapped) {
        Wrapped = animatedIcon(RawIcon, displayName);
        wrappedIconCache.set(name, Wrapped);
      }
      return <Wrapped {...props} />;
    }
    const { size, className, style } = props;
    const sizedByClass = className !== undefined && SIZE_CLASS.test(className);
    return (
      <span
        data-icon=""
        aria-hidden={props['aria-hidden'] ?? true}
        style={style}
        className={cn(
          'inline-flex shrink-0 items-center justify-center [&_svg]:size-full!',
          !sizedByClass && iconSizeTokenClass(size),
          className,
        )}
      >
        <StaticIcon
          size={size ?? 24}
          {...(effectiveStrokeWidth !== undefined ? { strokeWidth: effectiveStrokeWidth } : {})}
        />
      </span>
    );
  }
  LazyAnimatedIcon.displayName = displayName;
  return LazyAnimatedIcon;
}
