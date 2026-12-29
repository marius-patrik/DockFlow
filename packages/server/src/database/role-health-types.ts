/** Shared types for migrator/app role-separation health (parity §5). */

export interface RoleAttrs {
  name: string;
  exists: boolean;
  canLogin: boolean;
  superuser: boolean;
  bypassRls: boolean;
  createRole: boolean;
  createDb: boolean;
  replication: boolean;
}

export type RoleHealthWarning =
  | 'app-superuser'
  | 'app-bypass-rls'
  | 'app-create-role'
  | 'app-owns-tables'
  | 'migrator-missing'
  | 'migrator-same-as-app'
  | 'migration-url-unset'
  | 'migration-url-same-user'
  | 'panel-missing'
  | 'panel-privileged';

export type RoleSeparationStatus = 'separated' | 'partial' | 'unseparated';
