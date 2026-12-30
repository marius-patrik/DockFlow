import type { JobHandler } from './job-types';

/**
 * Handler registration contract (database.md §15/§19): exactly one
 * handler per `kind`, kinds are exact non-empty identities. A
 * duplicate registration would make dispatch ambiguous, so it
 * throws at startup — the worker never guesses which handler a
 * kind means. Kinds with no handler are not an error: their jobs
 * stay pending and visible until a handler registers.
 */
export function validateJobHandlers(handlers: readonly JobHandler[]): readonly JobHandler[] {
  const kinds = new Set<string>();
  for (const handler of handlers) {
    const kind = handler.kind;
    if (!kind.trim()) throw new Error('jobs worker: handler kind must not be empty');
    if (kind !== kind.trim()) {
      throw new Error(`jobs worker: handler kind ${JSON.stringify(kind)} has surrounding space`);
    }
    if (kind.length > 128) {
      throw new Error(
        `jobs worker: handler kind must be at most 128 characters, got ${kind.length}`,
      );
    }
    if (kinds.has(kind)) throw new Error(`jobs worker: duplicate handler for kind ${kind}`);
    kinds.add(kind);
  }
  return handlers;
}
