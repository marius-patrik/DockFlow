import { CAD_COLLAB_ROLES, type CadCollabRole } from './collaboration';

export const role = (v: unknown): CadCollabRole =>
  CAD_COLLAB_ROLES.includes(v as CadCollabRole) ? (v as CadCollabRole) : 'view';
