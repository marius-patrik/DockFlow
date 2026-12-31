import type { DocumentTextObject } from './text-object-types';

export function dashArray(dash: DocumentTextObject['outlineDash']): string {
  return dash === 'dashed'
    ? ' stroke-dasharray="6 4"'
    : dash === 'dotted'
      ? ' stroke-dasharray="2 3"'
      : '';
}
