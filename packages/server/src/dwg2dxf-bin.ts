import { existsSync } from 'node:fs';
import { resolveTool } from './resolve-tool';

export function dwg2dxfBin(
  envValue: string | undefined = process.env.DWG2DXF_BIN,
  exists: (candidate: string) => boolean = existsSync,
): string {
  return resolveTool(['libredwg', 'dwg2dxf'], envValue, {}, exists);
}
