import { cadRoleAtLeast } from './cad-role-at-least';
import type { CadCollabPermissions, CadCollabRole } from './collaboration';

export function cadRolePermissions(role: CadCollabRole | null): CadCollabPermissions {
  return {
    view: cadRoleAtLeast(role, 'view'),
    comment: cadRoleAtLeast(role, 'comment'),
    edit: cadRoleAtLeast(role, 'edit'),
    share: cadRoleAtLeast(role, 'admin'),
    lock: cadRoleAtLeast(role, 'edit'),
  };
}
