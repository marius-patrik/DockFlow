import type { ChildProcess } from 'node:child_process';
import { type ClientConnection, type RequestPermissionRequest, type RequestPermissionResponse, type SessionUpdate } from '@agentclientprotocol/sdk';
import type { HostInfo } from '@dockflow/client/lib/host-types';

export interface AcpAgentPreset {
  id: string;
  label: string;
  command: string;
  args: string[];
  description: string;
}

export type AcpEvent =
  | { type: 'update'; update: SessionUpdate }
  | { type: 'permission'; requestId: string; request: RequestPermissionRequest }
  | { type: 'done'; stopReason: string }
  | { type: 'error'; message: string };

export interface PendingPermission {
  request: RequestPermissionRequest;
  resolve: (response: RequestPermissionResponse) => void;
  timer: ReturnType<typeof setTimeout>;
}

export interface AcpTerminal {
  proc: ChildProcess;
  /** Captured output as byte chunks, tail-trimmed to outputByteLimit. */
  outputChunks: Buffer[];
  outputBytes: number;
  truncated: boolean;
  outputByteLimit: number;
  exit: Promise<{ exitCode: number | null; signal: string | null }>;
  exited: { exitCode: number | null; signal: string | null } | null;
  timer: ReturnType<typeof setTimeout>;
}

export interface AcpSession {
  /** Dockflow-side session id (returned to the UI). */
  id: string;
  /** Agent-side ACP session id from session/new. */
  acpSessionId: string;
  agentId: string;
  conversationId: number;
  userId: string;
  proc: ChildProcess;
  connection: ClientConnection;
  status: 'running' | 'error' | 'stopped';
  error?: string | undefined;
  prompting: boolean;
  createdAt: Date;
  stderrTail: string;
  events: AcpEvent[];
  listeners: Set<(event: AcpEvent) => void>;
  permissions: Map<string, PendingPermission>;
  terminals: Map<string, AcpTerminal>;
  /** Selected SSH host at start (SSH slice 3); undefined = Local. */
  host?: HostInfo | undefined;
  /** Agent cwd: local ROOT or resolved absolute remote root. */
  root: string;
}
