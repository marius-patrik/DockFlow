import type { CSSProperties } from 'react';
import {
  SHELL_ELEMENT_MAP,
  type ShellElementInstance,
  type ShellRegionId,
} from '@/lib/shell-layout';

export function instanceStyle(
  instance: ShellElementInstance,
  region: ShellRegionId,
): CSSProperties {
  const style = instance.style ?? {};
  const sidebar = region === 'sidebar';
  const grow = instance.flexGrow ?? 0;
  // Sidebar column sizing contract: fixed chrome (Pinned, account, …)
  // keeps its intrinsic height and never shrinks; the growing element
  // (the file-tree lower section) starts from a 0% basis and absorbs
  // all leftover/shortfall, scrolling internally. The old 0 1 auto +
  // min-height:0 on every element let a tall lower section (its
  // basis:auto intrinsic height is the full un-scrolled list) force
  // Pinned/account wrappers to shrink below their content, which then
  // overflowed visibly and overlapped the section below. An explicit
  // non-auto basis from layout edit mode is still honoured; the
  // shrink/basis controls keep their meaning in the bars.
  const scrollSection = sidebar && instance.elementId === 'file-tree';
  // Fixed chrome in the bars (catalogue defaultFlexShrink 0, e.g. the
  // menubar #1825): the wrapper must never allocate less than the
  // content's natural width, or the content overflows visibly over its
  // neighbours (wrapper overflow is visible for popups/edit chrome).
  // Flexible neighbours (omnibar grow+shrink, min-width 0) absorb the
  // width pressure instead. Enforced here as well as in parse, so an
  // instance built without parse cannot reintroduce the shrink.
  const fixedChrome =
    !sidebar && SHELL_ELEMENT_MAP.get(instance.elementId)?.defaultFlexShrink === 0;
  return {
    flexGrow: grow,
    flexShrink:
      fixedChrome || (sidebar && grow === 0 && !scrollSection) ? 0 : (instance.flexShrink ?? 1),
    flexBasis:
      sidebar && grow > 0 && (instance.flexBasis ?? 'auto') === 'auto'
        ? '0%'
        : (instance.flexBasis ?? 'auto'),
    alignSelf:
      instance.align && instance.align !== 'auto'
        ? instance.align === 'start'
          ? 'flex-start'
          : instance.align === 'end'
            ? 'flex-end'
            : instance.align
        : undefined,
    background: style.background,
    padding: style.padding !== undefined ? `${style.padding}px` : undefined,
    margin: style.margin !== undefined ? `${style.margin}px` : undefined,
    borderRadius: style.radius !== undefined ? `${style.radius}px` : undefined,
    border:
      style.borderWidth !== undefined
        ? `${style.borderWidth}px solid ${style.borderColor ?? 'var(--border)'}`
        : undefined,
    gap: style.gap !== undefined ? `${style.gap}px` : undefined,
    fontSize: style.fontSize !== undefined ? `${style.fontSize}px` : undefined,
    fontWeight: style.fontWeight !== undefined ? style.fontWeight : undefined,
    opacity: style.opacity,
    marginTop: style.marginAuto && region === 'sidebar' ? 'auto' : undefined,
    marginLeft: style.marginAuto && region !== 'sidebar' ? 'auto' : undefined,
    // min-*: 0 on the region's main axis, or flex-shrink/basis can never
    // go below the content size (the omnibar stayed at its fixed width).
    // In the sidebar only growers / the scroll section may go below
    // content height; fixed elements keep the intrinsic floor (above).
    // Fixed bar chrome keeps a max-content floor for the same reason.
    minWidth: fixedChrome ? 'max-content' : 0,
    minHeight: sidebar && (grow > 0 || scrollSection) ? 0 : undefined,
  };
}
