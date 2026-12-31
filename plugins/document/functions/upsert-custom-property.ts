import type { CustomProperty } from './backstage';

export function upsertCustomProperty(
  list: CustomProperty[],
  prop: CustomProperty,
): CustomProperty[] {
  const name = prop.name.trim();
  if (!name) return list;
  const next = { ...prop, name };
  const index = list.findIndex((item) => item.name.toLowerCase() === name.toLowerCase());
  if (index === -1) return [...list, next];
  return list.map((item, i) => (i === index ? next : item));
}
