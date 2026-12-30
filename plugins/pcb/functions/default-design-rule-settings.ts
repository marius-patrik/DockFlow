import type { DesignRuleSettings, ViaProtectionSide } from './board-setup';

export function defaultDesignRuleSettings(): DesignRuleSettings {
  const side = (): ViaProtectionSide => ({
    tenting: true,
    covering: false,
    plugging: false,
    filling: false,
  });
  return {
    teardrops: {
      enabled: false,
      pads: true,
      vias: true,
      lengthRatio: 1.0,
      widthRatio: 0.9,
      maxLengthMm: 1.0,
      curved: true,
      perNetClass: {},
      perPad: {},
      perVia: {},
    },
    tuningProfiles: [],
    viaProtection: { front: side(), back: side(), perNetClass: {} },
  };
}
