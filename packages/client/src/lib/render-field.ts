import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { formatFieldDate } from './format-field-date';

/** Live text for a field shape; fixed date fields keep their stored text. */
export function renderField(
  shape: SlideShape,
  slideIndex: number,
  slideTotal: number,
  now = new Date(),
): string {
  switch (shape.fieldKind) {
    case 'slideNumber':
      return String(slideIndex + 1);
    case 'slideTotal':
      return String(slideTotal);
    case 'dateTime':
      return shape.fieldAutoUpdate
        ? formatFieldDate(now, shape.fieldFormat, shape.fieldLanguage, shape.fieldCalendar)
        : shape.text;
    default:
      return shape.text;
  }
}
