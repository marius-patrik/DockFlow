import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { splitShortcutLabel } from '@/lib/shortcut-chips/split-shortcut-label';

/**
 * One shortcut rendered as individual key chips (⌘ + , Ctrl Shift Z),
 * styled entirely by the --kbd-* theme vars so profiles restyle every
 * menu/palette/tooltip shortcut as data. Chord strokes get a wider gap.
 */
/**
 * Pair each item with a content-derived React key, disambiguating
 * exact duplicates by occurrence. Keeps keys stable across renders
 * for the same list contents without using the array index as key.
 */
function keyedByOccurrence<T>(items: readonly T[], keyOf: (item: T) => string) {
  const seen = new Map<string, number>();
  return items.map((item, index) => {
    const base = keyOf(item);
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    return { item, index, key: occurrence === 0 ? base : `${base}#${occurrence}` };
  });
}

export function ShortcutChips({ label, className }: { label: string; className?: string }) {
  const strokes = splitShortcutLabel(label);
  if (strokes.length === 0) return null;
  return (
    <span
      data-slot="shortcut-chips"
      role="img"
      aria-label={label}
      className={`inline-flex shrink-0 items-center gap-(--kbd-chord-gap) ${className ?? ''}`}
    >
      {strokes.map((keys, strokeIndex) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static label, chords may repeat a stroke
        <KbdGroup key={strokeIndex} className="gap-(--kbd-gap)">
          {keys.map((key, keyIndex) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static label, keys may repeat in a chord
            <Kbd key={keyIndex} aria-hidden="true">
              {key}
      {keyedByOccurrence(strokes, (keys) => keys.join('+')).map(({ item: keys, key }) => (
        <KbdGroup key={key} className="gap-(--kbd-gap)">
          {keyedByOccurrence(keys, (keyName) => keyName).map(({ item: keyName, key: chipKey }) => (
            <Kbd key={chipKey} aria-hidden="true">
              {keyName}
            </Kbd>
          ))}
        </KbdGroup>
      ))}
    </span>
  );
}
