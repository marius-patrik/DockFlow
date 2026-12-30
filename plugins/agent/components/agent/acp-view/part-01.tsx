import type { AcpAgent, Conversation } from '../api';

export type Block =
  | { kind: 'text' | 'thought'; text: string }
  | { kind: 'permission'; decision: Record<string, unknown> }
  | { kind: 'tool'; tool: Record<string, unknown> }
  | { kind: 'plan'; entries: unknown[] }
  | { kind: 'file'; part: Record<string, unknown> }
  | { kind: 'unknown'; label: string; raw: unknown };

export interface PermissionRequest {
  requestId: string;
  request: Record<string, unknown>;
}

export type Phase = 'idle' | 'starting' | 'ready' | 'running' | 'error' | 'stopped';

export const IGNORED_UPDATES = new Set([
  'user_message_chunk', // already shown as the user's own message
  'available_commands_update',
  'current_mode_update',
  'config_option_update',
  'session_info_update',
]);

export interface AcpViewProps {
  conversation: Conversation;
  agent: AcpAgent | undefined;
  onPersisted: () => void;
}
export { applyUpdate } from './apply-update.';
export { asRecord } from './as-record.';
export { blocksToParts } from './blocks-to-parts.';
