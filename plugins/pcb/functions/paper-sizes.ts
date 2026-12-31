/**
 * Canonical KiCad paper sizes: [long edge, short edge] in mm
 * (landscape), as KiCad names them. library-files.ts re-exports this
 * as PAPER_SIZES; schematic-graphics derives PAPER_SIZES_MM by adding
 * the Ledger alias. Document/slide/label paper tables are separate
 * contracts (different ids, units and rounding) and stay separate.
 */
export const KICAD_PAPER_SIZES_MM: Record<string, [number, number]> = {
  A5: [210, 148.5],
  A4: [297, 210],
  A3: [420, 297],
  A2: [594, 420],
  A1: [841, 594],
  A0: [1189, 841],
  Letter: [279.4, 215.9],
  Legal: [355.6, 215.9],
  Tabloid: [431.8, 279.4],
};
