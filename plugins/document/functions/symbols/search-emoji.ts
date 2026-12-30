import { fold } from './fold';
import { EMOJI_CATEGORIES } from './symbol-model';

export function searchEmoji(
  query: string,
): Array<{ char: string; name: string; category: string }> {
  const needle = fold(query.trim());
  const out: Array<{ char: string; name: string; category: string }> = [];
  for (const category of EMOJI_CATEGORIES) {
    for (const entry of category.emoji) {
      if (!needle || fold(entry.name).includes(needle) || entry.char === query.trim()) {
        out.push({ ...entry, category: category.id });
      }
    }
  }
  return out;
}
