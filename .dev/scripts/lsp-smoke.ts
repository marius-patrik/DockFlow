/**
 * LSP slice 0+1 smoke: spawn the host against a fixture workspace with
 * the real TypeScript server (tsc --lsp), assert initialize,
 * diagnostics (pull), hover, definition, references, symbols and
 * completion. Run: bun .dev/scripts/lsp-smoke.ts
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  LANGUAGE_SERVERS,
  languageServerById,
  languageServersForLanguage,
} from '../../packages/server/src/lsp/registry';
import { parseRemoteProbe } from '../../packages/server/src/lsp/resolve-remote-server';
import { resolveServerCommand } from '../../packages/server/src/lsp/resolve-server-command';
import { LspSession } from '../../packages/server/src/lsp/session';
import { remoteServerCommand } from '../../packages/server/src/lsp/spawn-server';

let failures = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};

// Slice 4: SSH probe parsing + remote spawn command quoting.
const probe = parseRemoteProbe(
  'root=/Users/x/dev/app\nnode=/opt/homebrew/bin/node\nbun=\ntls=\ntsc=yes\ntsversion=7.1.2\n',
);
check(
  'remote probe resolves project typescript',
  probe.workspaceRoot === '/Users/x/dev/app' &&
    probe.resolved?.command[1] === '/Users/x/dev/app/node_modules/typescript/bin/tsc',
  probe.detail,
);
const noServer = parseRemoteProbe('root=/home/x/app\nnode=\nbun=\ntls=\ntsc=no\ntsversion=\n');
check('remote probe reports missing server', noServer.resolved === null, noServer.detail);
check(
  'remote command quotes paths',
  remoteServerCommand("/tmp/a'b", ['node', '/tmp/a b/tsc', '--lsp']) ===
    "cd '/tmp/a'\\''b' && exec 'node' '/tmp/a b/tsc' '--lsp'",
  remoteServerCommand("/tmp/a'b", ['node', '/tmp/a b/tsc', '--lsp']),
);

const root = await mkdtemp(path.join(tmpdir(), 'dockflow-lsp-'));
try {
  await mkdir(path.join(root, 'src'), { recursive: true });
  await writeFile(
    path.join(root, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { strict: true, target: 'ES2022', module: 'ESNext' } }),
  );
  await writeFile(
    path.join(root, 'src', 'greet.ts'),
    'export function greet(name: string): string {\n  return ' + "'hello ' + name;\n}\n",
  );
  await writeFile(
    path.join(root, 'src', 'main.ts'),
    "import { greet } from './greet';\nconst message: number = greet('dockflow');\nconsole.log(message);\n",
  );

  const definition = languageServerById('typescript');
  if (!definition) throw new Error('typescript definition missing');
  const session = new LspSession('smoke-user', root, definition);
  await session.ensureStarted();
  check('initialize', session.running && Boolean(session.initializeResult?.capabilities));
  check(
    'server source',
    Boolean(session.resolved),
    `${session.resolved?.source} ${session.resolved?.version}`,
  );

  const diagnostics = await session.diagnosticsFor('packages/client/src/main.ts');
  const items = diagnostics[0]?.items ?? [];
  check(
    'diagnostics pull finds type error',
    items.some((item) => item.severity === 1 && String(item.message).includes('string')),
    items.map((item) => String(item.message)).join('; '),
  );

  const hover = await session.positionRequest<{ contents?: unknown } | null>(
    'textDocument/hover',
    'packages/client/src/main.ts',
    1,
    26,
  );
  check('hover', JSON.stringify(hover?.contents ?? '').includes('greet'));

  const definitionResult = await session.positionRequest<unknown>(
    'textDocument/definition',
    'packages/client/src/main.ts',
    1,
    26,
  );
  check(
    'definition jumps to greet.ts',
    JSON.stringify(definitionResult).includes('greet.ts'),
    JSON.stringify(definitionResult).slice(0, 200),
  );

  const references = await session.positionRequest<unknown[]>(
    'textDocument/references',
    'packages/client/src/greet.ts',
    0,
    17,
    { context: { includeDeclaration: true } },
  );
  check('references', Array.isArray(references) && references.length >= 2);

  const doc = await session.openDocumentFromDisk('packages/client/src/greet.ts', 'agent');
  const symbols = await session.request<unknown[]>('textDocument/documentSymbol', {
    textDocument: { uri: doc.uri },
  });
  check('document symbols', JSON.stringify(symbols).includes('greet'));

  const completion = await session.positionRequest<{ items?: unknown[] } | unknown[]>(
    'textDocument/completion',
    'packages/client/src/main.ts',
    2,
    8,
    { context: { triggerKind: 1 } },
  );
  const completionItems = Array.isArray(completion) ? completion : (completion?.items ?? []);
  check('completion', completionItems.length > 0, `${completionItems.length} items`);

  // Slice 2: rename across files through the applyEdit broker.
  const renameEdit = await session.positionRequest<never>(
    'textDocument/rename',
    'packages/client/src/greet.ts',
    0,
    17,
    { newName: 'salute' },
  );
  const renameResult = await session.applyWorkspaceEdit({
    edit: renameEdit as never,
    label: 'Rename to salute',
  });
  const greetAfter = await readFile(path.join(root, 'src', 'greet.ts'), 'utf8');
  const mainAfter = await readFile(path.join(root, 'src', 'main.ts'), 'utf8');
  check(
    'rename applies across files',
    renameResult.applied && greetAfter.includes('function salute') && mainAfter.includes('salute('),
    JSON.stringify(renameResult),
  );

  // Slice 2: formatting edits apply through the same broker.
  await writeFile(path.join(root, 'src', 'messy.ts'), 'export const x={a:1,b:2};\n');
  const messyDoc = await session.openDocumentFromDisk('packages/client/src/messy.ts', 'agent');
  const formatEdits = await session.request<unknown[]>('textDocument/formatting', {
    textDocument: { uri: messyDoc.uri },
    options: { tabSize: 2, insertSpaces: true },
  });
  const formatResult = await session.applyWorkspaceEdit({
    edit: { changes: { [messyDoc.uri]: (formatEdits ?? []) as never[] } },
    label: 'Format messy.ts',
  });
  const messyAfter = await readFile(path.join(root, 'src', 'messy.ts'), 'utf8');
  check(
    'formatting applies',
    formatResult.applied && messyAfter.includes('{ a: 1, b: 2 }'),
    messyAfter.trim(),
  );

  // Slice 2: code actions are offered for the type error.
  const mainDoc = await session.openDocumentFromDisk('packages/client/src/main.ts', 'agent');
  await session.refreshDiagnostics(mainDoc);
  const actions = await session.request<unknown[]>('textDocument/codeAction', {
    textDocument: { uri: mainDoc.uri },
    range: { start: { line: 1, character: 0 }, end: { line: 1, character: 40 } },
    context: {
      diagnostics: session.cachedDiagnostics(mainDoc.uri),
      only: ['source.organizeImports', 'quickfix'],
    },
  });
  check(
    'code actions offered',
    Array.isArray(actions) && actions.length > 0,
    `${actions?.length ?? 0} actions`,
  );

  await session.stop();
  check('shutdown', session.state === 'stopped');

  // Slice 3: registry breadth + resolution.
  check(
    'tier-1 registry breadth',
    LANGUAGE_SERVERS.length >= 16,
    `${LANGUAGE_SERVERS.length} servers`,
  );
  check(
    'priority selection',
    languageServersForLanguage('typescript')[0]?.id === 'typescript' &&
      languageServersForLanguage('python')[0]?.id === 'pyright' &&
      languageServersForLanguage('json')[0]?.id === 'json',
  );
  const biome = languageServerById('biome');
  const biomeResolved = biome ? resolveServerCommand(biome, root) : null;
  check('biome resolves (bundled/workspace)', Boolean(biomeResolved), biomeResolved?.source);
  if (biome && biomeResolved) {
    await writeFile(
      path.join(root, 'biome.json'),
      JSON.stringify({ formatter: { enabled: true } }),
    );
    await writeFile(path.join(root, 'src', 'lint.ts'), 'export const unused = 1;\ndebugger;\n');
    const biomeSession = new LspSession('smoke-user', root, biome);
    await biomeSession.ensureStarted();
    check('biome initialize', biomeSession.running);
    const biomeDiagnostics = await biomeSession.diagnosticsFor('packages/client/src/lint.ts');
    check(
      'biome diagnostics push',
      (biomeDiagnostics[0]?.items.length ?? 0) > 0,
      biomeDiagnostics[0]?.items.map((item) => String(item.message)).join('; '),
    );
    await biomeSession.stop();
  }
  const marksman = languageServerById('marksman');
  check(
    'uninstalled server resolves null or PATH',
    marksman !== null &&
      (resolveServerCommand(marksman, root) === null ||
        resolveServerCommand(marksman, root)?.source === 'PATH'),
  );
} finally {
  await rm(root, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`${failures} LSP smoke check(s) failed`);
  process.exit(1);
}
console.log('LSP smoke all ok');
