import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { splitShortcutLabel } from '@/lib/shortcut-chips/split-shortcut-label';

/**
 * One shortcut rendered as individual key chips (⌘ + , Ctrl Shift Z),
 * styled entirely by the --kbd-* theme vars so profiles restyle every
 * menu/palette/tooltip shortcut as data. Chord strokes get a wider gap.
 */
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
            </Kbd>
          ))}
        </KbdGroup>
      ))}
    </span>
  );
}
