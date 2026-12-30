import { CAD_VERSION_PREFIX } from './versioning';

export function parseCadVersionRowName(name: string): { designId: number; version: number } | null {
  if (!name.startsWith(CAD_VERSION_PREFIX)) return null;
  const parts = name.slice(CAD_VERSION_PREFIX.length).split(':');
  if (parts.length !== 2) return null;
  const designId = Number(parts[0]);
  const version = Number(parts[1]);
  if (!Number.isInteger(designId) || designId <= 0) return null;
  if (!Number.isInteger(version) || version <= 0) return null;
  return { designId, version };
}
