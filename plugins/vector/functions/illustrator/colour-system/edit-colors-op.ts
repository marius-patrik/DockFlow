// --- Edit Colours ------------------------------------------------------------------
export type EditColorsOp =
  | { op: 'adjust-balance'; red: number; green: number; blue: number }
  | { op: 'blend-front-to-back' }
  | { op: 'blend-horizontal' }
  | { op: 'blend-vertical' }
  | { op: 'convert-cmyk' }
  | { op: 'convert-rgb' }
  | { op: 'convert-grayscale' }
  | { op: 'invert' }
  | { op: 'saturate'; amount: number }
  | { op: 'overprint-black'; threshold: number };
