import { contentControlDisplayText } from './content-control-display-text';
import { normalizeContentControl } from './normalize-content-control';

const escapeTypstText = (text: string): string => text.replace(/([\\#*_`$<>[\]@~])/g, '\\$1');

/**
 * Typst clause: metadata marker carrying the full model (exact
 * round-trip through the inline parser) plus the rendered value.
 * The placeholder is never rendered as content.
 */
export function contentControlTypst(raw: unknown): string {
  const control = normalizeContentControl(raw);
  const marker = encodeURIComponent(JSON.stringify(control));
  const head = `#metadata("dockflow-content-control:${marker}")`;
  if (control.kind === 'picture' && control.pictureSrc && !control.pictureSrc.startsWith('data:')) {
    const alt = control.pictureAlt
      ? `, alt: "${control.pictureAlt.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
      : '';
    const src = control.pictureSrc.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
    return `#box[${head}#image("${src}"${alt})]`;
  }
  const display = contentControlDisplayText(control);
  if (!display) return `#box[${head}]`;
  return `#box[${head}${escapeTypstText(display).replaceAll('\n', ' \\ ')}]`;
}
