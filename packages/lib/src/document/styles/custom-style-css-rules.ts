import { characterStyleCss } from '@dockflow/lib/document/styles/character-style-css';
import { type DocumentStyle, STYLES_BY_ID } from '@dockflow/lib/document/styles/document-styles';
import { paragraphStyleCss } from '@dockflow/lib/document/styles/paragraph-style-css';
import { styleCatalogue } from '@dockflow/lib/document/styles/style-catalogue';

/**
 * Stylesheet rules for custom styles, scoped to the editor surface.
 * Editing a definition restyles every instance live; direct
 * formatting stays inline and wins per property.
 */
export function customStyleCssRules(custom: DocumentStyle[]): string {
  const catalogue = styleCatalogue(custom);
  const rules: string[] = [];
  for (const style of custom) {
    const css =
      style.kind === 'paragraph'
        ? paragraphStyleCss(style.id, catalogue)
        : characterStyleCss(style.id, catalogue);
    if (!css) continue;
    const selector =
      style.kind === 'paragraph'
        ? `.dockflow-doc-editor [data-style-id="${style.id}"]`
        : `.dockflow-doc-editor span[data-character-style="${style.id}"]`;
    // A built-in override must beat the built-in inline CSS the
    // extension rendered; new user styles have no inline style CSS,
    // so direct formatting (inline) still wins over their rules.
    const declarations = STYLES_BY_ID.has(style.id)
      ? css
          .split('; ')
          .map((declaration) => `${declaration} !important`)
          .join('; ')
      : css;
    rules.push(`${selector} { ${declarations} }`);
  }
  return rules.join('\n');
}
