import { emptyUsage } from './empty-usage';
import type { EditableFootprint } from './footprint-editor';
import type { CatalogueItem, UsageState } from './library-manager';
import type { EditableSymbol } from './symbol-editor';

export function buildCatalogue(
  symbols: EditableSymbol[],
  footprints: EditableFootprint[],
  usage: UsageState = emptyUsage(),
): CatalogueItem[] {
  const recentAt = new Map(usage.recent.map((entry) => [entry.libId, entry.at]));
  const decorate = (item: Omit<CatalogueItem, 'favourite' | 'recentAt'>): CatalogueItem => ({
    ...item,
    favourite: usage.favourites.includes(item.libId),
    recentAt: recentAt.get(item.libId) ?? null,
  });
  return [
    ...symbols.map((symbol) =>
      decorate({
        kind: 'symbol' as const,
        libId: symbol.libId,
        library: symbol.libId.split(':')[0] ?? '',
        name: symbol.name,
        description: symbol.description,
        keywords: symbol.keywords,
        fields: Object.fromEntries(symbol.fields.map((field) => [field.name, field.value])),
        datasheet: symbol.datasheet === '~' ? '' : symbol.datasheet,
        footprint: symbol.footprint,
        model3d: '',
        pinCount: symbol.pins.length,
      }),
    ),
    ...footprints.map((footprint) =>
      decorate({
        kind: 'footprint' as const,
        libId: footprint.libId,
        library: footprint.library,
        name: footprint.name,
        description: footprint.description,
        keywords: footprint.keywords,
        fields: { Type: footprint.type, Pads: String(footprint.pads.length) },
        datasheet: '',
        footprint: footprint.libId,
        model3d: footprint.models[0]?.path ?? '',
        pinCount: footprint.pads.length,
      }),
    ),
  ];
}
