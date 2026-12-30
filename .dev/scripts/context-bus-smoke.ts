import { capContextItems } from '../../packages/client/src/lib/cap-context-items';
import { isSensitiveContextItem } from '../../packages/client/src/lib/is-sensitive-context-item';
import { issueBranchName } from '../../packages/client/src/lib/issue-branch-name';
import { makeContextItem } from '../../packages/client/src/lib/make-context-item';
import { parseGithubRemote } from '../../packages/client/src/lib/parse-github-remote';
import { pullRequestPrefill } from '../../packages/client/src/lib/pull-request-prefill';
import { renderContextItems } from '../../packages/client/src/lib/render-context-items';
import { singleHunkPatch } from '../../packages/client/src/lib/single-hunk-patch';
import { splitFileDiff } from '../../packages/client/src/lib/split-file-diff';

let failures = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}`);
  if (!ok) failures++;
};

const big = makeContextItem({
  kind: 'file',
  label: 'big.ts',
  source: { panelId: 'files', targetType: 'file' },
  ref: { path: 'packages/client/src/big.ts' },
  body: 'x'.repeat(200_000),
  language: 'typescript',
});
const [capped] = capContextItems([big]);
check('item cap 64KiB', new TextEncoder().encode(capped!.body).length <= 64 * 1024);
check('truncated set', Boolean(capped!.truncated));
check(
  'render header+fence',
  renderContextItems([capped!]).includes('### Context: big.ts (packages/client/src/big.ts) [file]'),
);
const many = capContextItems(
  Array.from({ length: 8 }, (_, i) =>
    makeContextItem({
      kind: 'text',
      label: `t${i}`,
      source: { panelId: 'agent', targetType: 'agent-message' },
      body: 'y'.repeat(60_000),
    }),
  ),
);
check(
  'send cap 256KiB',
  many.reduce((n, i) => n + new TextEncoder().encode(i.body).length, 0) <= 256 * 1024,
);
check(
  'env sensitive',
  isSensitiveContextItem(
    makeContextItem({
      kind: 'file',
      label: '.env',
      source: { panelId: 'files', targetType: 'file' },
      ref: { path: '.env' },
      body: '',
    }),
  ),
);
check(
  'keychain sensitive',
  isSensitiveContextItem(
    makeContextItem({
      kind: 'text',
      label: 'k',
      source: { panelId: 'keychain', targetType: 'keychain-item' },
      body: 'x',
    }),
  ),
);
// Slices 3-4: create-PR helpers + per-hunk patch against a scratch repo.
check(
  'github remote parse',
  parseGithubRemote('git@github.com:example-org/example-repo.git')?.name === 'example-repo' &&
    parseGithubRemote('https://example.com/a/b.git') === null,
);
check('issue branch name', issueBranchName(7, 'Fix login!') === 'issue-7-fix-login');
check('pr prefill', pullRequestPrefill('feat/x', ['Add thing']).title === 'Add thing');
{
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync, readFileSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'dockflow-hunk-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.email', 'smoke@example.com');
  git('config', 'user.name', 'Smoke');
  const original = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
  writeFileSync(join(dir, 'a.txt'), original);
  git('add', '.');
  git('commit', '-qm', 'init');
  const edited = original.replace('line 2', 'LINE TWO').replace('line 28', 'LINE 28');
  writeFileSync(join(dir, 'a.txt'), edited);
  const diff = git('diff', '--', 'a.txt');
  const fileDiff = splitFileDiff(diff);
  check('two hunks split', fileDiff.hunks.length === 2);
  // Reject hunk 0 (reverse-apply), accept hunk 1 (stage it).
  const reject = singleHunkPatch(fileDiff, 0) ?? '';
  execFileSync('git', ['apply', '--reverse', '--unidiff-zero'], { cwd: dir, input: reject });
  check(
    'hunk reject restores lines',
    readFileSync(join(dir, 'a.txt'), 'utf8').includes('line 2\n'),
  );
  const accept = singleHunkPatch(splitFileDiff(git('diff', '--', 'a.txt')), 0) ?? '';
  execFileSync('git', ['apply', '--cached', '--unidiff-zero'], { cwd: dir, input: accept });
  check('hunk accept stages', git('diff', '--cached').includes('LINE 28'));
}
if (failures) process.exit(1);
console.log('context-bus smoke: all ok');
