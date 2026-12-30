import { normalizeTextObject } from './normalize-text-object';

export function textObjectToText(raw: unknown): string {
  const object = normalizeTextObject(raw);
  if (object.kind === 'signature') {
    return [
      object.signedName ? `Signed: ${object.signedName}` : 'Signature line',
      object.signerName,
      object.signerTitle,
      object.signedAt ? object.signedAt.slice(0, 10) : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (object.kind === 'object') {
    return object.content || object.fileName || object.objectType;
  }
  return object.text;
}
