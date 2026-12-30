import type { HostInfo } from '@dockflow/client/lib/host-types';

export interface WatchedPollOptions {
  host: HostInfo;
  workspaceRoot: string;
  documentRelPaths: string[];
  watchedMtimes: Map<string, number | null>;
  notify(method: string, params: unknown): void;
  refreshAllDiagnostics(): Promise<void>;
}
