import type { CustomProperty } from './backstage';

export function removeCustomProperty(list: CustomProperty[], name: string): CustomProperty[] {
  return list.filter((item) => item.name.toLowerCase() !== name.toLowerCase());
}
