import type { ShaderNodeDef } from './shader-node-catalogue-shader';
import { SHADER_NODE_CATALOGUE } from './shader-nodes';

export function searchShaderNodes(query: string): ShaderNodeDef[] {
  const q = query.trim().toLowerCase();
  const addable = SHADER_NODE_CATALOGUE.filter(
    (d) => d.type !== 'group' && d.type !== 'groupInput' && d.type !== 'groupOutput',
  );
  if (!q) return addable;
  return addable.filter(
    (d) =>
      d.label.toLowerCase().includes(q) ||
      d.category.toLowerCase().includes(q) ||
      d.type.toLowerCase().includes(q),
  );
}
