import type { CSSProperties } from 'react';
import {
  isFlexibleShellElement,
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
  // Bar width-pressure contract (#1854), derived from the registry
  // declaration: fixed-content elements (menubar, repo selector,
  // app-version readout, icon buttons, …) keep their intrinsic width
  // — shrink 0 plus the automatic minimum size as floor — whatever a
  // stored instance carries. Only registry-declared flexible
  // absorbers (omnibar, command centre, global toolbar, window title,
  // spacer) shrink below content, so width pressure lands on content
  // designed to truncate/overflow instead of clipping a label.
  const flexible = isFlexibleShellElement(instance.elementId);
  return {
    flexGrow: grow,
    flexShrink:
      sidebar && grow === 0 && !scrollSection ? 0 : flexible ? (instance.flexShrink ?? 1) : 0,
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
    // min-*: 0 on the region's main axis for flexible absorbers, or
    // flex-shrink/basis can never go below the content size (the
    // omnibar stayed at its fixed width). Fixed-content bar elements
    // keep the automatic minimum size (intrinsic floor, #1854); the
    // sidebar cross axis stays 0 so column content can truncate.
    // In the sidebar only growers / the scroll section may go below
    // content height; fixed elements keep the intrinsic floor (above).
    minWidth: sidebar || flexible ? 0 : undefined,
    minHeight: sidebar && (grow > 0 || scrollSection) ? 0 : undefined,
  };
}
