/** Permission prompts (§21): every request explains why, scope, revoke. */
export type PermissionKind =
  'clipboard' | 'notifications' | 'camera' | 'microphone' | 'agent-files' | 'agent-terminal';

export interface PermissionPrompt {
  kind: PermissionKind;
  whyKey: string;
  scopeKey: string;
  revokeKey: string;
}

export function permissionPrompt(kind: PermissionKind): PermissionPrompt {
  return {
    kind,
    whyKey: `trust.permission.${kind}.why`,
    scopeKey: `trust.permission.${kind}.scope`,
    revokeKey: `trust.permission.${kind}.revoke`,
  };
}
