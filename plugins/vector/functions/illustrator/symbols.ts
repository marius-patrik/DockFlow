export type SymbolismTool =
  'sprayer' | 'shifter' | 'scruncher' | 'sizer' | 'spinner' | 'stainer' | 'screener' | 'styler';

export interface SymbolismOptions {
  diameter: number;
  intensity: number; // percent
  density: number; // percent (sprayer)
  symbolId?: string | undefined;
  color?: string | undefined;
}
export { symbolBounds } from './symbol-bounds';
