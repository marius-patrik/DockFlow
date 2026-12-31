import { blankTransition } from '@dockflow/client/lib/blank-transition';
import { normalizeTransition } from '@dockflow/client/lib/normalize-transition';
import type { Slide, SlideTransition } from '@dockflow/plugin-slide/functions/slide-model';
import { xmlAttr } from './xml-attr';

const ELEMENT_KIND: Record<string, SlideTransition['kind']> = {
  fade: 'fade',
  push: 'push',
  wipe: 'wipe',
  split: 'split',
  reveal: 'reveal',
  randomBar: 'randomBars',
  circle: 'shape',
  diamond: 'shape',
  plus: 'shape',
  pull: 'uncover',
  cover: 'cover',
  cut: 'cut',
  dissolve: 'dissolve',
  checker: 'checkerboard',
  blinds: 'blinds',
  wheel: 'clock',
  ripple: 'ripple',
  honeycomb: 'honeycomb',
  glitter: 'glitter',
  vortex: 'vortex',
  shred: 'shred',
  switch: 'switch',
  flip: 'flip',
  gallery: 'gallery',
  cube: 'cube',
  doors: 'doors',
  box: 'box',
  zoom: 'zoom',
  ferris: 'ferrisWheel',
  conveyor: 'conveyor',
  rotate: 'rotate',
  window: 'window',
  orbit: 'orbit',
  pan: 'pan',
  morph: 'morph',
};

const DIR8: Record<string, SlideTransition['direction']> = {
  l: 'left',
  r: 'right',
  u: 'top',
  d: 'bottom',
  lu: 'topLeft',
  ru: 'topRight',
  ld: 'bottomLeft',
  rd: 'bottomRight',
};

/** Parse every §6 DrawingML transition element back (slice 16),
 * including the p14 Morph extension and sndAc sound. */
export function parseTransition(xml: string): Slide['transition'] {
  const block = xml.match(/<p:transition([^>]*)>([\s\S]*?)<\/p:transition>/);
  if (!block) return blankTransition();
  const inner = block[2] ?? ''!;
  const morph = inner.includes('morph');
  const el = inner.match(/<p:([A-Za-z]+)([^>]*)\/>/);
  const element = morph ? 'morph' : (el?.[1] ?? 'fade');
  const attrs = el?.[2] ?? '';
  const kind = ELEMENT_KIND[element] ?? 'fade';
  const dir = xmlAttr(attrs, 'dir') ?? '';
  const spokesRaw = Number(xmlAttr(attrs, 'spokes') ?? 1);
  const snd = inner.match(/<p:snd[^>]*name="([^"]*)"/);
  return normalizeTransition({
    ...blankTransition(),
    kind,
    durationMs: Number(xmlAttr(block[1] ?? '', 'dur') ?? 700),
    advanceOnClick: xmlAttr(block[1] ?? '', 'advClick') !== '0',
    advanceAfterMs: Number(xmlAttr(block[1] ?? '', 'advTm') ?? 0),
    direction: DIR8[dir] ?? 'left',
    orientation: dir === 'vert' || xmlAttr(attrs, 'orient') === 'vert' ? 'vertical' : 'horizontal',
    inOut: dir === 'in' ? 'in' : 'out',
    shape: element === 'diamond' || element === 'plus' || element === 'box' ? element : 'circle',
    throughBlack: xmlAttr(attrs, 'thruBlk') === '1',
    pattern: xmlAttr(attrs, 'pattern') === 'vertical' ? 'vertical' : 'horizontal',
    spokes: ([1, 2, 4, 8].includes(spokesRaw) ? spokesRaw : 1) as 1 | 2 | 4 | 8,
    sound: snd?.[1] ?? 'none',
    soundLoop: /<p:stSnd[^>]*loop="1"/.test(inner),
  });
}
