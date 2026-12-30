import { animatedIcon, type IconProps } from '@dockflow/lib/components/AnimatedIcon';
import type { ComponentType } from 'react';

/**
 * PDF-panel adapter over the shared AnimatedIcon wrapper
 * (@dockflow/lib/components/AnimatedIcon): parent-button hover triggering,
 * class-based sizing, `appearance.animateIcons` + reduced-motion
 * handling all live there. This module only maps raw lucide-animated
 * components to wrapped ones (cached, so component identity is stable)
 * for the panel's `<HoverAnimatedIcon icon={…}>` call sites and for
 * toolbar contributions (`ComponentType<{className}>`).
 *
 * Icons with no lucide-animated equivalent stay static lucide-react
 * (ZoomIn, ZoomOut, Printer, Trash2 — verified against lucide-animated
 * 1.0.5 exports); everything else in the PDF panel is animated.
 */

type RawIcon = Parameters<typeof animatedIcon>[0];

const cache = new WeakMap<RawIcon, ComponentType<IconProps>>();

export function wrappedAnimatedIcon(icon: RawIcon): ComponentType<IconProps> {
  let wrapped = cache.get(icon);
  if (!wrapped) {
    wrapped = animatedIcon(icon, icon.displayName ?? 'PdfIcon');
    cache.set(icon, wrapped);
  }
  return wrapped;
}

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

/** Toolbar-contribution icon shape; parent hover via the shared wrapper. */
export function toolbarAnimatedIcon(icon: RawIcon): ComponentType<{ className?: string }> {
  return wrappedAnimatedIcon(icon);
}
