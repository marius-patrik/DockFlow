import type { CadDesign } from '../../cad-types';
import { stableStringify } from './stable-stringify';

/** Hash of everything a drawing depends on; mismatch = out of date. */
export function drawingModelHash(design: CadDesign): string {
  const relevant = {
    features: design.features,
    componentDefinitions: design.componentDefinitions,
    components: design.components,
    joints: design.joints,
    parameters: design.parameters,
    configurations: design.configurations,
    activeConfigurationId: design.activeConfigurationId,
    sheetMetalRule: design.sheetMetalRule,
    bodyMaterialId: design.bodyMaterialId,
    componentMaterialIds: design.componentMaterialIds,
    customMaterials: design.customMaterials,
  };
  const text = stableStringify(relevant);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
