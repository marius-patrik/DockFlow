import { defaultCharacterAttrs } from './default-character-attrs';
import { defaultParagraphAttrs } from './default-paragraph-attrs';
import type { CharacterAttrs, ParagraphAttrs, TextNode, VectorDocument } from './model';

/** Resolve a text node's effective attrs: defaults ← styles ← direct. */
export function resolveTextAttrs(
  doc: VectorDocument,
  node: TextNode,
): { character: CharacterAttrs; paragraph: ParagraphAttrs } {
  const character = defaultCharacterAttrs(node.fontSize);
  const paragraph = defaultParagraphAttrs();
  const paraStyle = doc.paragraphStyles.find((s) => s.id === node.paragraphStyleId);
  if (paraStyle) {
    // based-on chain, root first
    const chain = [paraStyle];
    let cursor = paraStyle;
    while (cursor.basedOnId) {
      const parent = doc.paragraphStyles.find((s) => s.id === cursor.basedOnId);
      if (!parent || chain.includes(parent)) break;
      chain.unshift(parent);
      cursor = parent;
    }
    for (const style of chain) {
      Object.assign(paragraph, style.attrs);
      if (style.character) Object.assign(character, style.character);
    }
  }
  const charStyle = doc.characterStyles.find((s) => s.id === node.characterStyleId);
  if (charStyle) Object.assign(character, charStyle.attrs);
  if (node.paragraph) Object.assign(paragraph, node.paragraph);
  if (node.character) Object.assign(character, node.character);
  character.fontSize = node.character?.fontSize ?? charStyle?.attrs.fontSize ?? node.fontSize;
  return { character, paragraph };
}
