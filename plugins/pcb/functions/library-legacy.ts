export interface LegacyMigration {
  symbols: Array<{
    name: string;
    referencePrefix: string;
    description: string;
    footprint: string;
    datasheet: string;
    pins: Array<{ number: string; name: string; x: number; y: number; electricalType: string }>;
  }>;
  footprints: Array<{
    name: string;
    description: string;
    pads: Array<{
      number: string;
      x: number;
      y: number;
      width: number;
      height: number;
      drill: number;
      type: 'smd' | 'thru_hole';
    }>;
  }>;
  report: string[];
}

export const LEGACY_PIN_TYPES: Record<string, string> = {
  I: 'input',
  O: 'output',
  B: 'bidirectional',
  T: 'tri_state',
  P: 'passive',
  U: 'unspecified',
  W: 'power_in',
  w: 'power_out',
  C: 'open_collector',
  E: 'open_emitter',
  N: 'no_connect',
};
