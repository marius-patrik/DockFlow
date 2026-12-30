import { EMOJI_CATEGORIES, fold } from '@dockflow/plugin-slide/functions/slide-comments-text';

export function searchEmoji(query: string): { char: string; name: string; category: string }[] {
  const q = fold(query.trim());
  const all = EMOJI_CATEGORIES.flatMap((c) =>
    c.items.map(([char, name]) => ({ char, name, category: c.id })),
  );
  return q ? all.filter((e) => fold(e.name).includes(q) || e.char === query.trim()) : all;
}
