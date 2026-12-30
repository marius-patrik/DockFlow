import { CAD_COLLAB_PREFIX } from './collaboration';
import { isCadCollabRowName } from './is-cad-collab-row-name';

export function parseCadCollabRowName(name: string): number | null {
  if (!isCadCollabRowName(name)) return null;
  const id = Number(name.slice(CAD_COLLAB_PREFIX.length));
  return Number.isInteger(id) && id > 0 ? id : null;
}
