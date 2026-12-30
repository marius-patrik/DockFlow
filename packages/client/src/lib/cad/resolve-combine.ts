import type { CadCombineFeature, CadCombineOperation, CadToolShape } from '../cad-types';
import { COMBINE_OPERATIONS, type ResolvedCombine, TOOL_SHAPES } from './modify';
import { vec } from './modify-vec';
import { toolVolume } from './tool-volume';

export function resolveCombine(feature: Partial<CadCombineFeature>): ResolvedCombine {
  const warnings: string[] = [];
  const operation = COMBINE_OPERATIONS.includes(feature.operation as CadCombineOperation)
    ? (feature.operation as CadCombineOperation)
    : 'join';
  const toolShape = TOOL_SHAPES.includes(feature.toolShape as CadToolShape)
    ? (feature.toolShape as CadToolShape)
    : 'box';
  const toolSize = vec(feature.toolSize, [10, 10, 10]);
  if (toolSize.some((v) => v <= 0)) warnings.push('tool size must be positive');
  const keepTool = feature.keepTool === true;
  if (keepTool && operation === 'join') {
    warnings.push('keep-tool with join keeps the tool as a separate solid too');
  }
  return {
    operation,
    toolShape,
    toolSize,
    toolOrigin: vec(feature.toolOrigin, [0, 0, 0]),
    keepTool,
    toolVolume: toolVolume(toolShape, toolSize),
    warnings,
  };
}
