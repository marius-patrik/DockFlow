import type { ListItem } from './lists';

export function promoteDemote(items: ListItem[], index: number, dir: 1 | -1): ListItem[] {
  return items.map((it, i) =>
    i === index ? { ...it, level: Math.min(8, Math.max(0, it.level + dir)) } : it,
  );
}
