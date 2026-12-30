import { CAD_VERSION_PREFIX } from './versioning';

export function cadVersionRowName(designId: number, version: number): string {
  return `${CAD_VERSION_PREFIX}${designId}:${version}`;
}
