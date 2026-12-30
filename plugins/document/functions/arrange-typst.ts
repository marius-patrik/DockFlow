import { isDefaultArrange } from './is-default-arrange';
import { normalizeObjectArrange } from './normalize-object-arrange';

/** Typst export clause: place/float/box around the object content. */
export function arrangeTypst(raw: unknown, content: string): string {
  const arrange = normalizeObjectArrange(raw);
  if (isDefaultArrange(arrange) || arrange.hidden) return arrange.hidden ? '' : content;
  let body = content;
  if (arrange.widthCm || arrange.heightCm) {
    const dims = [
      arrange.widthCm ? `width: ${arrange.widthCm}cm` : '',
      arrange.heightCm ? `height: ${arrange.heightCm}cm` : '',
    ]
      .filter(Boolean)
      .join(', ');
    body = `#box(${dims})[${body}]`;
  }
  if (arrange.rotation) body = `#rotate(${arrange.rotation}deg, reflow: true)[${body}]`;
  if (arrange.flipH || arrange.flipV) {
    body = `#scale(x: ${arrange.flipH ? '-100%' : '100%'}, y: ${arrange.flipV ? '-100%' : '100%'})[${body}]`;
  }
  const d = arrange.distanceCm;
  if (arrange.wrap === 'square' || arrange.wrap === 'tight' || arrange.wrap === 'through') {
    const side = arrange.horizontal.align === 'right' ? 'right' : 'left';
    return `#float(${side}, clearance: ${Math.max(d.left, d.right, d.top, d.bottom)}cm)[${body}]`;
  }
  if (arrange.wrap === 'top-bottom') {
    const align =
      arrange.horizontal.align === 'right'
        ? 'right'
        : arrange.horizontal.align === 'centre'
          ? 'center'
          : 'left';
    return `#align(${align})[#block(above: ${d.top}cm, below: ${d.bottom}cm)[${body}]]`;
  }
  if (arrange.wrap === 'behind' || arrange.wrap === 'front') {
    const dx = arrange.horizontal.offsetCm;
    const dy = arrange.vertical.offsetCm;
    return `#place(dx: ${dx}cm, dy: ${dy}cm)[${body}]`;
  }
  return body;
}
