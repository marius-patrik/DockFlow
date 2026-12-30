export interface RollbackDb<Tx> {
  transaction: (fn: (tx: Tx) => Promise<void>) => Promise<void>;
}
