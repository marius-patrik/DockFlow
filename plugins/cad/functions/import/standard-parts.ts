/** Stored mesh cap: binary base64 in the feature, inside the 4 MB
 * document bound. Larger files import truncated with a warning. */
export const MAX_STORED_TRIANGLES = 150_000;

export interface CadStandardPart {
  id: string;
  label: string;
  standard: string;
  sizes: string[];
  description: string;
}

/** McMaster-Carr-style catalogue: parametric, generated as editable
 * features (never a dumb solid), metric coarse thread sizes. */
export const CAD_STANDARD_PARTS: CadStandardPart[] = [
  {
    id: 'socket-head-cap-screw',
    label: 'Socket head cap screw',
    standard: 'ISO 4762 / DIN 912',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Cylindrical head with hex socket, plain shank (thread cosmetic).',
  },
  {
    id: 'hex-bolt',
    label: 'Hex head bolt',
    standard: 'ISO 4017 / DIN 933',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Hex head, plain shank (thread cosmetic).',
  },
  {
    id: 'hex-nut',
    label: 'Hex nut',
    standard: 'ISO 4032 / DIN 934',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Hex prism with through clearance hole (thread cosmetic).',
  },
  {
    id: 'flat-washer',
    label: 'Flat washer',
    standard: 'ISO 7089 / DIN 125',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Annular disc, normal series.',
  },
  {
    id: 'dowel-pin',
    label: 'Dowel pin',
    standard: 'ISO 2338 / DIN 7',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Plain cylindrical pin, chamfered ends approximated.',
  },
];

// across-flats (4017/4032), nut height, washer OD/thickness, socket.
export const STANDARD_DIMENSIONS: Record<
  string,
  {
    d: number;
    headD: number;
    headH: number;
    hex: number;
    nutH: number;
    washerD: number;
    washerT: number;
    socket: number;
  }
> = {
  M3: { d: 3, headD: 5.5, headH: 3, hex: 5.5, nutH: 2.4, washerD: 7, washerT: 0.5, socket: 2.5 },
  M4: { d: 4, headD: 7, headH: 4, hex: 7, nutH: 3.2, washerD: 9, washerT: 0.8, socket: 3 },
  M5: { d: 5, headD: 8.5, headH: 5, hex: 8, nutH: 4.7, washerD: 10, washerT: 1, socket: 4 },
  M6: { d: 6, headD: 10, headH: 6, hex: 10, nutH: 5, washerD: 12, washerT: 1.6, socket: 5 },
  M8: { d: 8, headD: 13, headH: 8, hex: 13, nutH: 6.8, washerD: 16, washerT: 1.6, socket: 6 },
  M10: { d: 10, headD: 16, headH: 10, hex: 16, nutH: 8.4, washerD: 20, washerT: 2, socket: 8 },
  M12: { d: 12, headD: 18, headH: 12, hex: 18, nutH: 10.8, washerD: 24, washerT: 2.5, socket: 10 },
};
