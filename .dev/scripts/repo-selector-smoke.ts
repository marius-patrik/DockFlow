import { DEFAULT_REPO } from '../../packages/server/src/active-repo';
import { isInternalWorkspacePath } from '../../packages/server/src/is-internal-workspace-path';
import { isValidOwnerRepo } from '../../packages/server/src/is-valid-owner-repo';
import { listLocalRepos } from '../../packages/server/src/list-local-repos';
import { resolveRepoRoot } from '../../packages/server/src/resolve-repo-root';
import { resolveWorkspacePath } from '../../packages/server/src/resolve-workspace-path';

let passed = 0;
let failed = 0;
function check(name: string, condition: boolean) {
  if (condition) passed += 1;
  else {
    failed += 1;
    console.error(`FAIL ${name}`);
  }
}

check('owner/repo valid', isValidOwnerRepo('example-org', 'example-repo'));
check('owner traversal rejected', !isValidOwnerRepo('..', 'dockflow'));
check('repo traversal rejected', !isValidOwnerRepo('owner', '..'));
check('repo slash rejected', !isValidOwnerRepo('owner', 'a/b'));

const defaultRoot = await resolveRepoRoot(DEFAULT_REPO.id);
check('default repo resolves', defaultRoot !== null);
check('local traversal rejected', (await resolveRepoRoot('local:..')) === null);
check('local nested rejected', (await resolveRepoRoot('local:a/b')) === null);
check('clone traversal rejected', (await resolveRepoRoot('clone:../etc')) === null);
check('github id not activatable', (await resolveRepoRoot('github:owner/repo')) === null);
check('unknown local rejected', (await resolveRepoRoot('local:no-such-folder-xyz')) === null);

const local = await listLocalRepos();
check('local list includes default first', local[0]?.id === DEFAULT_REPO.id);

// Internal-dir rules follow the root: data/ is internal only in Dockflow.
check('data internal in dockflow root', isInternalWorkspacePath('data/gh/x/hosts.yml'));
check(
  'data ordinary in other root',
  !isInternalWorkspacePath('data/notes.txt', '/tmp/some-other-repo'),
);
check(
  '.git internal in other root',
  isInternalWorkspacePath('.git/config', '/tmp/some-other-repo'),
);

// Path resolution honours an explicit root and still blocks escapes/env.
const other = resolveWorkspacePath('packages/client/src/index.ts', '/tmp/some-other-repo');
check('explicit root resolves', other.abs === '/tmp/some-other-repo/packages/client/src/index.ts');
let escapeBlocked = false;
try {
  resolveWorkspacePath('../secret.txt', '/tmp/some-other-repo');
} catch {
  escapeBlocked = true;
}
check('escape blocked in other root', escapeBlocked);
let envBlocked = false;
try {
  resolveWorkspacePath('.env', '/tmp/some-other-repo');
} catch {
  envBlocked = true;
}
check('env blocked in other root', envBlocked);

console.log(`repo-selector smoke: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
