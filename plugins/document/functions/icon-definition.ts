import { ICON_CATALOGUE, type IconDefinition } from './shapes';

export function iconDefinition(id: string): IconDefinition {
  return ICON_CATALOGUE.find((entry) => entry.id === id) ?? ICON_CATALOGUE[0]!;
}
