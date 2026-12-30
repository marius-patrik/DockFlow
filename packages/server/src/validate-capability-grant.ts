import path from 'node:path';
import type { CapabilityGrant } from './user-workspace-data';

export function validateCapabilityGrant(input: CapabilityGrant): CapabilityGrant {
  const host = input.host.trim();
  if (!host || host.length > 200 || /[\0\s]/.test(host)) {
    throw new Error('capability grant host must be 1-200 characters without whitespace');
  }
  const pathPrefix = input.pathPrefix.trim();
  if (!path.isAbsolute(pathPrefix) && !/^[A-Za-z]:[\\/]/.test(pathPrefix)) {
    throw new Error(`capability grant path prefix must be absolute, got: ${pathPrefix}`);
  }
  if (pathPrefix.includes('\0')) throw new Error('capability grant path prefix is invalid');
  if (input.access !== 'read' && input.access !== 'write') {
    throw new Error(`capability grant access must be read or write, got: ${input.access}`);
  }
  const normalized = path.normalize(pathPrefix);
  return {
    host,
    pathPrefix: normalized.length > 1 ? normalized.replace(/\/+$/, '') : normalized,
    access: input.access,
  };
}
