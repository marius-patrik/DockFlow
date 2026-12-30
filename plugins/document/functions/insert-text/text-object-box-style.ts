import { normalizeTextObject } from './normalize-text-object';

export function textObjectBoxStyle(raw: unknown): string {
  const object = normalizeTextObject(raw);
  const parts = [`width:${object.widthCm}cm`, `height:${object.heightCm}cm`, 'max-width:100%'];
  if (object.rotation) parts.push(`transform:rotate(${object.rotation}deg)`);
  if (object.wrap === 'square' || object.wrap === 'tight' || object.wrap === 'through') {
    parts.push('float:left', 'margin:0.2cm 0.4cm 0.2cm 0');
  } else if (object.wrap === 'behind' || object.wrap === 'in-front') {
    parts.push('position:relative', object.wrap === 'behind' ? 'z-index:-1' : 'z-index:2');
  } else {
    parts.push('margin:0.35em auto');
  }
  return parts.join(';');
}
