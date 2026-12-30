import type { DocumentTextObject } from './text-object-types';

export function effectFilter(object: DocumentTextObject, id: string): string {
  if (object.effect === 'shadow')
    return `<filter id="${id}"><feDropShadow dx="3" dy="3" stdDeviation="3" flood-opacity="0.35"/></filter>`;
  if (object.effect === 'glow' || object.effect === 'soft-edge')
    return `<filter id="${id}"><feGaussianBlur stdDeviation="${object.effect === 'glow' ? 2.5 : 1.2}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  if (object.effect === 'bevel')
    return `<filter id="${id}"><feDropShadow dx="1.5" dy="1.5" stdDeviation="0.6" flood-opacity="0.5"/><feDropShadow dx="-1" dy="-1" stdDeviation="0.6" flood-color="#ffffff" flood-opacity="0.6"/></filter>`;
  return '';
}
