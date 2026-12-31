import { type A11yLocale, type AnnouncementEvent, STRINGS } from './accessibility';

export function announce(event: AnnouncementEvent, locale: A11yLocale = 'en'): string {
  const table = STRINGS[locale] ?? STRINGS.en;
  const fill = (template: string, values: Record<string, string | number>) =>
    template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
  switch (event.type) {
    case 'selection':
      return fill(table.selected ?? '', event);
    case 'tool':
      return fill(table.tool ?? '', event);
    case 'colour':
      return fill(table.colour ?? '', event);
    case 'transform':
      return fill(table.transform ?? '', {
        name: event.name,
        x: Math.round(event.x),
        y: Math.round(event.y),
        width: Math.round(event.width),
        height: Math.round(event.height),
      });
    case 'artboard':
      return fill(table.artboard ?? '', event);
    case 'layer':
      return fill(table.layer ?? '', event);
    case 'message':
      return fill(table[event.severity] ?? '{message}', event);
    case 'comment':
      return fill(table.comment ?? '', {
        position: event.position,
        total: event.total,
        text: event.text,
        state: (event.resolved ? table.resolved : table.unresolved) ?? '',
      });
    case 'boundary':
      return table.boundary ?? '';
    case 'anchor':
      return fill(table.anchor ?? '', {
        position: event.position,
        total: event.total,
        x: Math.round(event.x),
        y: Math.round(event.y),
      });
  }
}
