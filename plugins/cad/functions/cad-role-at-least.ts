import { type CadCollabRole, ROLE_RANK } from './collaboration';

export function cadRoleAtLeast(role: CadCollabRole | null, needed: CadCollabRole): boolean {
  return role !== null && ROLE_RANK[role] >= ROLE_RANK[needed];
}
