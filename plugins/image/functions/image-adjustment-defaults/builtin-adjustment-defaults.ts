/**
 * Built-in adjustment parameters a new adjustment layer starts
 * from before the account saves its own defaults (Photoshop's
 * Save Defaults in Shadows/Highlights and the HDR Toning preset
 * save). Saved defaults merge over these per adjustment type.
 */
export const BUILTIN_ADJUSTMENT_DEFAULTS: Record<string, Record<string, unknown>> = {
  'shadows-highlights': {
    shadowAmount: 0.35,
    shadowTone: 50,
    shadowRadius: 30,
    highlightAmount: 0.35,
    highlightTone: 50,
    highlightRadius: 30,
    colourCorrection: 20,
    midtoneContrast: 0,
    blackClip: 0.01,
    whiteClip: 0.01,
  },
  'hdr-toning': {
    hdrMethod: 'local-adaptation',
    hdrRadius: 30,
    hdrStrength: 50,
    hdrDetail: 50,
    hdrShadow: 0,
    hdrHighlight: 0,
    vibrance: 0,
    saturation: 0,
  },
};
