import type { CadDesign, CadSheetMetalRule } from '../cad-types';
import { DEFAULT_SHEET_METAL_RULE } from './sheet-metal';

export function sheetMetalRuleOf(design: CadDesign): CadSheetMetalRule {
  return { ...DEFAULT_SHEET_METAL_RULE, ...(design.sheetMetalRule ?? {}) };
}
