import type { ContentControlValidation } from './content-controls';
import { str } from './content-controls-str';
import { normalizeContentControl } from './normalize-content-control';

function isIsoCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return (
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
  );
}

/** Per-kind value validation; empty is valid (placeholder shows). */
export function validateContentControl(raw: unknown): ContentControlValidation {
  const control = normalizeContentControl(raw);
  const errors: string[] = [];
  if (
    (control.kind === 'drop-down-list' || control.kind === 'building-block-gallery') &&
    control.value &&
    control.options.length &&
    !control.options.some((option) => option.value === control.value)
  ) {
    errors.push('value-not-in-list');
  }
  if (control.kind === 'date-picker' && control.value && !isIsoCalendarDate(control.value)) {
    errors.push('date-not-iso');
  }
  if (control.kind === 'plain-text' && !control.allowParagraphs && /[\r\n]/.test(control.value)) {
    errors.push('plain-text-multiline');
  }
  if (
    control.kind === 'picture' &&
    control.pictureSrc &&
    !/^(data:image\/|https?:\/\/|\/|\.\/)/.test(control.pictureSrc)
  ) {
    errors.push('picture-reference');
  }
  const rawObj = (raw ?? {}) as Record<string, unknown>;
  if (str(rawObj.xmlMapping, 500).trim() && !control.xmlMapping) {
    errors.push('xml-mapping-path');
  }
  for (const child of control.children) {
    errors.push(...validateContentControl(child).errors);
  }
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}
