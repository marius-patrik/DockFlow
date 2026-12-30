import type { DocumentShape } from './shapes';

/** CSS box for the node view: real cm size, rotation and flips. */
export function shapeBoxStyle(shape: DocumentShape): string {
  const transforms = [
    shape.rotation ? `rotate(${shape.rotation}deg)` : '',
    shape.flipH ? 'scaleX(-1)' : '',
    shape.flipV ? 'scaleY(-1)' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    `width:${shape.widthCm}cm;height:${shape.heightCm}cm;max-width:100%;` +
    (transforms ? `transform:${transforms};` : '')
  );
}
