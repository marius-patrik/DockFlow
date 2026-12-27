import type { Slide } from '../../lib/slide-model';
import { xmlAttr } from './xml-attr';

export function parseTransition(xml: string): Slide['transition'] {
  const block = xml.match(/<p:transition([^>]*)>([\s\S]*?)<\/p:transition>/);
  if (!block) return { kind: 'none', durationMs: 700, advanceOnClick: true, advanceAfterMs: 0 };
  const kind = block[2].includes('<p:push')
    ? 'push'
    : block[2].includes('<p:wipe')
      ? 'wipe'
      : block[2].includes('<p:zoom')
        ? 'zoom'
        : block[2].includes('<p:dissolve')
          ? 'dissolve'
          : block[2].includes('<p:split')
            ? 'split'
            : 'fade';
  return {
    kind,
    durationMs: Number(xmlAttr(block[1], 'dur') ?? 700),
    advanceOnClick: xmlAttr(block[1], 'advClick') !== '0',
    advanceAfterMs: Number(xmlAttr(block[1], 'advTm') ?? 0),
  } as Slide['transition'];
}
