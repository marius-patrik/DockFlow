import type { ClientManifestEntry } from './music-residency';

export const CLIENT_AUDIO_EXTENSIONS: readonly string[] = [
  'mp3',
  'm4a',
  'aac',
  'flac',
  'wav',
  'aiff',
  'aif',
  'ogg',
  'oga',
  'opus',
  'webm',
  'wma',
  'ape',
  'wv',
  'mpc',
  'tta',
  'dsf',
  'dff',
  'm4b',
];

export interface ClientTrackName {
  title: string;
  artist: string;
  album: string;
  trackNo: number | null;
  format: string;
}

export type ClientSourceMode = 'file-system-access' | 'directory-input' | 'tauri' | 'none';

export interface ClientSourceCapability {
  mode: ClientSourceMode;
  canPickFolder: boolean;
  canPersistHandles: boolean;
  canRescan: boolean;
  canWatch: boolean;
  note: string;
}

export interface ResidencyDepthPrefs {
  autoRescanOnOpen: boolean;
  markMissingOnRescan: boolean;
  maxFiles: number;
  maxDepth: number;
}

export const RESIDENCY_DEPTH_PREF_DEFAULTS: ResidencyDepthPrefs = {
  autoRescanOnOpen: false,
  markMissingOnRescan: true,
  maxFiles: 5000,
  maxDepth: 12,
};

export type DevicePermission = 'granted' | 'prompt' | 'denied' | 'unknown';

export interface DeviceSource {
  id: string;
  deviceId: string;
  deviceName: string;
  name: string;
  mode: ClientSourceMode;
  permission: DevicePermission;
  trackCount: number;
  missingCount: number;
  lastSeenAt: string | null;
}

export interface ClientSyncPlan {
  register: Array<ClientManifestEntry & ClientTrackName>;
  update: ClientManifestEntry[];
  markMissing: ClientManifestEntry[];
  unchanged: number;
  skippedNonAudio: number;
}

export type RecoveryAction =
  'regrant-permission' | 'rescan-folder' | 'pick-folder-again' | 'play-other-copy' | 'remove-copy';

export interface CopyMovePlan {
  allowed: boolean;
  direction: 'client-to-server' | 'server-to-client' | 'unsupported';
  steps: string[];
  reasons: string[];
  requiresDeviceOnline: boolean;
  verifyHash: boolean;
}

export interface DeleteCopyPlan {
  allowed: boolean;
  reasons: string[];
  requiresConfirmation: boolean;
}

export type QuotaState = 'unlimited' | 'ok' | 'warning' | 'over';

export interface ServerQuotaPlan {
  quotaBytes: number | null;
  usedBytes: number;
  incomingBytes: number;
  projectedBytes: number;
  headroomBytes: number | null;
  percentUsed: number | null;
  state: QuotaState;
  fits: boolean;
  reasons: string[];
}

export interface ClientStorageEstimate {
  usageBytes: number | null;
  quotaBytes: number | null;
  freeBytes: number | null;
  percentUsed: number | null;
  state: 'ok' | 'warning' | 'full' | 'unknown';
  persistent: boolean | null;
}
