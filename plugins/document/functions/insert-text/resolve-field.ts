import type { BuildingBlockContext } from './building-block-types';
import { formatDateTime } from './format-date-time';

export function resolveField(field: string, context: BuildingBlockContext = {}): string {
  const date = context.date ? new Date(context.date) : new Date();
  switch (field) {
    case 'page':
      return String(context.page ?? 1);
    case 'numpages':
      return String(context.totalPages ?? 1);
    case 'date':
      return formatDateTime(date, 'date-long', context.locale);
    case 'time':
      return formatDateTime(date, 'time', context.locale);
    case 'filename':
      return context.filename ?? '';
    default:
      return String(context[field as keyof BuildingBlockContext] ?? '');
  }
}
