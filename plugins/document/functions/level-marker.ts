import { toRoman } from './list-format-to-roman';
import type { ListLevelDef, MultilevelDef } from './lists';
import { toAlpha } from './to-alpha';

function styled(style: ListLevelDef['style'], v: number, legal: boolean): string {
  if (legal) return String(v).padStart(2, '0');
  switch (style) {
    case 'lowerAlpha':
      return toAlpha(v);
    case 'upperAlpha':
      return toAlpha(v).toUpperCase();
    case 'lowerRoman':
      return toRoman(v).toLowerCase();
    case 'upperRoman':
      return toRoman(v);
    case 'padded':
      return String(v).padStart(2, '0');
    default:
      return String(v);
  }
}

/** Marker for item at `path` (1-based counters per level). */
export function levelMarker(def: MultilevelDef, path: number[]): string {
  const level = Math.min(8, Math.max(0, path.length - 1));
  const l = def.levels[level]!;
  if (l.style === 'none') return '';
  if (l.style === 'bullet') return l.pictureBullet ? '▣' : l.bullet;
  return l.format.replace(/%([1-9])/g, (_, d) => {
    const idx = Number(d) - 1;
    return styled(def.levels[idx]!.style, path[idx] ?? 1, l.legal);
  });
}
