import type { HostCapabilityAccess } from '@dockflow/client/db/tables/host-capability-grants';

export const USER_WORKSPACE_SUBDIRS = ['files', 'data', 'cache'] as const;

export interface UserWorkspaceRoot {
  root: string;
  files: string;
  data: string;
  cache: string;
}

export interface CapabilityGrant {
  host: string;
  pathPrefix: string;
  access: HostCapabilityAccess;
}
