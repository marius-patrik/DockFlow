import type { LayoutNode } from './types';

/**
 * Node data → CSS for the declarative renderer. Every visual value
 * comes from the document (size spec, element style, container
 * gap/align) so composition stays fully configurable; the only
 * default is the shell spacing token owning container gaps, the
 * one-owner spacing rule. Pure record out — the React renderer
 * applies it verbatim.
 * Contract: .agents/requirements/declarative-layout.md
 */
export function layoutNodeStyle(node: LayoutNode): Record<string, string | number> {
  const style: Record<string, string | number> = {};
  const size = node.size;
  if (size?.basis !== undefined) style.flexBasis = size.basis;
  if (size?.grow !== undefined) style.flexGrow = size.grow;
  if (size?.shrink !== undefined) style.flexShrink = size.shrink;
  if (size?.min !== undefined) {
    style.minWidth = size.min;
    style.minHeight = size.min;
  }
  if (size?.max !== undefined) {
    style.maxWidth = size.max;
    style.maxHeight = size.max;
  }
  if ('container' in node) {
    style.display =
      node.container === 'grid'
        ? 'grid'
        : node.container === 'stack' || node.container === 'overlay'
          ? 'grid'
          : 'flex';
    if (node.container === 'row') style.flexDirection = 'row';
    if (node.container === 'column') style.flexDirection = 'column';
    if (node.container === 'stack' || node.container === 'overlay') {
      style.gridTemplateAreas = '"layout-stack"';
    }
    style.gap = node.gap ?? 'var(--shell-spacing, 0px)';
    if (node.align) {
      style.alignItems =
        node.align === 'start' ? 'flex-start' : node.align === 'end' ? 'flex-end' : node.align;
    }
  }
  if ('split' in node) {
    style.display = 'flex';
    style.flexDirection = node.split === 'horizontal' ? 'row' : 'column';
    style.gap = 'var(--shell-spacing, 0px)';
  }
  if ('element' in node && node.style) {
    const element = node.style;
    if (element.background !== undefined) style.background = element.background;
    if (element.padding !== undefined) style.padding = `${element.padding}px`;
    if (element.radius !== undefined) style.borderRadius = `${element.radius}px`;
    if (element.opacity !== undefined) style.opacity = element.opacity;
    if (element.margin !== undefined) style.margin = `${element.margin}px`;
    if (element.marginAuto) style.marginInlineStart = 'auto';
    if (element.borderWidth !== undefined) {
      style.border = `${element.borderWidth}px solid ${element.borderColor ?? 'var(--border)'}`;
    }
    if (element.gap !== undefined) style.gap = `${element.gap}px`;
    if (element.fontSize !== undefined) style.fontSize = `${element.fontSize}px`;
    if (element.fontWeight !== undefined) style.fontWeight = element.fontWeight;
  }
  return style;
}
