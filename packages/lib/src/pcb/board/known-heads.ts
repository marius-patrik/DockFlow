import { formatNumber } from '@dockflow/lib/pcb/format-number';

export const KNOWN_HEADS = new Set([
  'version',
  'generator',
  'generator_version',
  'general',
  'paper',
  'title_block',
  'layers',
  'setup',
  'net',
  'footprint',
  'segment',
  'via',
  'zone',
  'gr_line',
  'gr_rect',
  'gr_circle',
  'gr_text',
  'gr_poly',
  'gr_arc',
  'gr_text_box',
  'dimension',
  'image',
  'table',
  'embedded_fonts',
  'group',
]);

export const f = formatNumber;
