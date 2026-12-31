import { TypePanelSectionsA } from './type-panel-sections-a';
import { TypePanelSectionsB } from './type-panel-sections-b';
import type { TypePanelProps } from './type-panel-state';
import { useTypePanel } from './use-type-panel';

/** Type sidebar: character/paragraph/OpenType/styles/text-area/composer/
 * story/spellcheck/glyphs sections. State and sections live in the sibling
 * type-panel-* files (ratchet god-file split). */
export function TypePanel(props: TypePanelProps) {
  const ctx = useTypePanel(props);
  const { node, character, paragraph } = ctx;
  if (!node || !character || !paragraph) {
    return (
      <p className="p-3 text-sm text-muted-foreground">
        Select a type object, or use the Type tool (T): click for point type, drag for area type.
      </p>
    );
  }
  const ready = { ...ctx, node, character, paragraph };
  return (
    <div>
      <TypePanelSectionsA ctx={ready} />
      <TypePanelSectionsB ctx={ready} />
    </div>
  );
}
