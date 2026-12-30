import type { TeardropShape, ViaProtectionSide } from './board-setup';

/** FR4 microstrip ballpark used when no tuning profile matches a net. */
export const FALLBACK_DELAY_PS_PER_MM = 6.0;

export const VIA_PROTECTION_FIELDS = ['tenting', 'covering', 'plugging', 'filling'] as const;

export interface NetDisplay {
  netClass: string;
  colour: string | null;
  visible: boolean;
}

export interface ResolvedTeardrop extends TeardropShape {
  decidedBy: 'pad' | 'via' | 'net-class' | 'global';
}

export interface TeardropItem {
  kind: 'pad' | 'via';
  label: string;
  net: string;
  layer: string;
  polygon: Array<[number, number]>;
  lengthMm: number;
  decidedBy: ResolvedTeardrop['decidedBy'];
}

export interface NetDelay {
  net: string;
  profile: string | null;
  lengthMm: number;
  delayPs: number;
  byLayer: Array<{ layer: string; lengthMm: number; delayPsPerMm: number; delayPs: number }>;
  /** True when no tuning profile matched and the fallback delay was used. */
  fallback: boolean;
}

export interface ResolvedViaProtection {
  front: ViaProtectionSide;
  back: ViaProtectionSide;
  decidedBy: 'net-class' | 'global';
}
