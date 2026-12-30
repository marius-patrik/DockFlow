/**
 * One `Idempotency-Key` header claims exactly one mutation
 * (database contracts §8). A batched tRPC request carries several
 * operations under the one header, so the key cannot name a single
 * intended mutation: refuse the whole request before any operation
 * executes, rather than claiming the key for the first operation
 * and conflicting the rest after partial execution. Returns the
 * refusal message, or null when the request may proceed (no key,
 * or a single operation — `?batch=1` with one path is one claim).
 */
export function idempotencyBatchRefusal(pathname: string, keyHeader: string | null): string | null {
  if (keyHeader === null) return null;
  const prefix = '/api/trpc/';
  if (!pathname.startsWith(prefix)) return null;
  const operations = pathname
    .slice(prefix.length)
    .split(',')
    .filter((operation) => operation.length > 0);
  if (operations.length <= 1) return null;
  return `Idempotency-Key cannot claim a batched request of ${operations.length} operations; send the mutation on its own with its key`;
}
