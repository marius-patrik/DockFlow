export interface ForwardOptions {
  matchBy?: 'reference' | 'path';
  reassignFootprints?: boolean;
  deleteExtraFootprints?: boolean;
}

export interface BackOptions {
  references?: boolean;
  values?: boolean;
  footprints?: boolean;
}

export interface SyncChange {
  reference: string;
  field: 'reference' | 'value' | 'footprint' | 'net';
  from: string;
  to: string;
}

export interface SyncReport {
  added: string[];
  removed: string[];
  changed: SyncChange[];
  unchanged: string[];
  keptExtra: string[];
  warnings: string[];
}
