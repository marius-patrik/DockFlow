/**
 * DarkFactory panel: proper UI surface for the DarkFactory plugin
 * (submodule at plugins/darkfactory, contract in @dockflow/sdk).
 * First slice lists the canonical operation set with honest
 * not-ported state; runs/pipelines/boards/releases land per
 * operation as parity is proven. See issue #1983.
 */

const OPERATIONS = [
  { id: 'ci.matrix', summary: 'Resolve CI matrix for a repo' },
  { id: 'ci.run', summary: 'Run one CI action' },
  { id: 'board.sync', summary: 'Sync project board state' },
  { id: 'pipeline.run', summary: 'Run a pipeline' },
  { id: 'release.cut', summary: 'Cut a release' },
  { id: 'config.materialize', summary: 'Materialize dfconfig projections' },
  { id: 'keychain.sign', summary: 'Sign a challenge with a keychain handle' },
  { id: 'keychain.verify', summary: 'Verify a signature for a keychain handle' },
] as const;

export function DarkFactoryPanel() {
  return (
    <section aria-label="DarkFactory">
      <h2>DarkFactory</h2>
      <p>
        DarkFactory runs as a plugin submodule. Operations below are the canonical contract from the
        SDK OpenAPI document; each one activates when its Rust port proves parity with the
        TypeScript implementation.
      </p>
      <ul>
        {OPERATIONS.map((operation) => (
          <li key={operation.id}>
            <code>{operation.id}</code> — {operation.summary} <em>(not ported yet)</em>
          </li>
        ))}
      </ul>
    </section>
  );
}
