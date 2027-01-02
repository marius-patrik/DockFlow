/**
 * DarkFactory contract surface. The canonical definition is
 * `openapi/darkfactory.yaml` in this package; these ids mirror its
 * operation set exactly and everything else (clap CLI, axum
 * adapter, tRPC-OpenAPI procedures, client panel) derives from it.
 */

export const DARKFACTORY_OPERATIONS = [
  { id: 'health', summary: 'Service health' },
  { id: 'operations.list', summary: 'List operations' },
  { id: 'ci.matrix', summary: 'Resolve CI matrix for a repo' },
  { id: 'ci.run', summary: 'Run one CI action' },
  { id: 'board.sync', summary: 'Sync project board state' },
  { id: 'pipeline.run', summary: 'Run a pipeline' },
  { id: 'release.cut', summary: 'Cut a release' },
  { id: 'config.materialize', summary: 'Materialize dfconfig projections' },
  { id: 'keychain.sign', summary: 'Sign a challenge with a keychain handle' },
  { id: 'keychain.verify', summary: 'Verify a signature for a keychain handle' },
] as const;

export type DarkFactoryOperationId = (typeof DARKFACTORY_OPERATIONS)[number]['id'];

/** Named refusal for an operation not ported yet. Never a stub success. */
export interface DarkFactoryNotPorted {
  error: 'not_ported';
  operation: DarkFactoryOperationId;
  ts_owner: string;
}

export interface DarkFactoryClient {
  health(): Promise<{ status: 'ok' }>;
  call(operation: DarkFactoryOperationId, input?: unknown): Promise<unknown>;
}

/** HTTP client for the DarkFactory axum adapter. */
export function createDarkFactoryClient(baseUrl: string): DarkFactoryClient {
  const base = baseUrl.replace(/\/$/, '');
  return {
    async health() {
      const response = await fetch(`${base}/health`);
      if (!response.ok) throw new Error(`DarkFactory health failed: ${response.status}`);
      return (await response.json()) as { status: 'ok' };
    },
    async call(operation, input) {
      const response = await fetch(`${base}/operations/${operation}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input ?? {}),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw Object.assign(new Error(`DarkFactory ${operation} failed: ${response.status}`), {
          body,
        });
      }
      return body;
    },
  };
}
