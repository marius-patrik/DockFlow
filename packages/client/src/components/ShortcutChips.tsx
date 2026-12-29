import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { splitShortcutLabel } from '@/lib/shortcut-chips/split-shortcut-label';
import { withContentKeys } from '@/lib/with-content-keys';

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
      {withContentKeys(strokes, (keys) => keys.join('+')).map(({ key: strokeKey, item: keys }) => (
        <KbdGroup key={strokeKey} className="gap-(--kbd-gap)">
          {withContentKeys(keys, (key) => key).map(({ key: chipKey, item: key }) => (
            <Kbd key={chipKey} aria-hidden="true">
              {key}
            </Kbd>
          ))}
        </KbdGroup>
      ))}
    </span>
  );
}
