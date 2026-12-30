import type { ListStyle } from './lists';
import { normalizeMultilevel } from './normalize-multilevel';

export function upsertListStyle(styles: ListStyle[], style: ListStyle): ListStyle[] {
  const clean = { ...style, builtin: false, def: normalizeMultilevel(style.def) };
  return [...styles.filter((s) => s.id !== clean.id), clean].slice(0, 50);
}
