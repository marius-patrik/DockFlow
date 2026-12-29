import { type PermissionKind, type PermissionPrompt, permissionPrompt } from './permission-prompt';

const KINDS: PermissionKind[] = [
  'clipboard',
  'notifications',
  'camera',
  'microphone',
  'agent-files',
  'agent-terminal',
];

export function allPermissionPrompts(): PermissionPrompt[] {
  return KINDS.map(permissionPrompt);
}
