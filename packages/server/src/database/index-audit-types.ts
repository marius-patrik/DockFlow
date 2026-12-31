/**
 * Index audit facts + verdicts (database.md §6): the collector
 * gathers catalog/stat facts from a live Postgres, the classifier
 * decides redundancy, unused-drop candidacy and extension-domain
 * readiness from those facts alone.
 */
export interface IndexAuditIndex {
  name: string;
  table: string;
  method: string;
  unique: boolean;
  primary: boolean;
  /** Backs a PK/unique/exclusion constraint — never droppable here. */
  constraintBacked: boolean;
  valid: boolean;
  /** Normalized key expressions in order (expression|opclass|direction). */
  keys: string[];
  /** INCLUDE columns (index-only payload, not search keys). */
  includeColumns: string[];
  predicate: string | null;
  idxScan: number;
  sizeBytes: number;
  /**
   * The only index leading with a foreign-key column on its table:
   * dropping it would turn parent deletes into child seq scans, so
   * an unused verdict never applies to it.
   */
  soleFkSupport: boolean;
}

export interface IndexAuditExtension {
  name: string;
  installed: boolean;
  available: boolean;
}

export interface IndexAuditAppendTable {
  table: string;
  estimatedRows: number;
  totalBytes: number;
  hasBrinIndex: boolean;
}

export interface IndexAuditFacts {
  indexes: IndexAuditIndex[];
  /** Seconds since pg_stat counters were reset; null when unknown. */
  statsResetAgeSeconds: number | null;
  extensions: IndexAuditExtension[];
  /** Embedding columns (pgvector `vector` or search_chunks.embedding; the HNSW domain). */
  vectorColumns: number;
  /** Range/ltree columns (the GiST domain). */
  rangeOrLtreeColumns: number;
  appendTables: IndexAuditAppendTable[];
  /** Representative window before idx_scan = 0 means unused. */
  minWindowSeconds?: number | undefined;
  /** Append-table size at which a BRIN candidate is named. */
  brinMinBytes?: number | undefined;
}

export interface RedundantIndexVerdict {
  name: string;
  table: string;
  /** The index that serves every search the redundant one serves. */
  coveredBy: string;
  kind: 'exact-duplicate' | 'prefix';
  sizeBytes: number;
}

export interface UnusedIndexVerdict {
  name: string;
  table: string;
  sizeBytes: number;
  /**
   * `drop-candidate` only after a representative stats window;
   * `watch` names why the evidence is not yet sufficient
   * (fail-closed: a short/unknown window never drops anything).
   */
  status: 'drop-candidate' | 'watch';
  reason: string;
}

export interface ExtensionReadinessVerdict {
  /** pg_trgm | gist | brin | hnsw */
  mechanism: string;
  status: 'in-use' | 'ready' | 'candidate' | 'no-domain' | 'blocked';
  reason: string;
}

export interface IndexAuditReport {
  indexCount: number;
  totalIndexBytes: number;
  redundant: RedundantIndexVerdict[];
  unused: UnusedIndexVerdict[];
  /** Bytes reclaimable from redundant + drop-candidate indexes. */
  reclaimableBytes: number;
  statsResetAgeSeconds: number | null;
  minWindowSeconds: number;
  extensions: ExtensionReadinessVerdict[];
}
