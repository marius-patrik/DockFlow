/**
 * LSP slice 0+1 smoke: spawn the host against a fixture workspace with
 * the real TypeScript server (tsc --lsp), assert initialize,
 * diagnostics (pull), hover, definition, references, symbols and
 * completion. Run: bun scripts/lsp-smoke.ts
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { languageServerById } from '../src/server/lsp/registry';
import { LspSession } from '../src/server/lsp/session';

let failures = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};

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

  const diagnostics = await session.diagnosticsFor('src/main.ts');
  const items = diagnostics[0]?.items ?? [];
  check(
    'diagnostics pull finds type error',
    items.some((item) => item.severity === 1 && String(item.message).includes('string')),
    items.map((item) => String(item.message)).join('; '),
  );

  const hover = await session.positionRequest<{ contents?: unknown } | null>(
    'textDocument/hover',
    'src/main.ts',
    1,
    26,
  );
  check('hover', JSON.stringify(hover?.contents ?? '').includes('greet'));

  const definitionResult = await session.positionRequest<unknown>(
    'textDocument/definition',
    'src/main.ts',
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
    'src/greet.ts',
    0,
    17,
    { context: { includeDeclaration: true } },
  );
  check('references', Array.isArray(references) && references.length >= 2);

  const doc = await session.openDocumentFromDisk('src/greet.ts', 'agent');
  const symbols = await session.request<unknown[]>('textDocument/documentSymbol', {
    textDocument: { uri: doc.uri },
  });
  check('document symbols', JSON.stringify(symbols).includes('greet'));

  const completion = await session.positionRequest<{ items?: unknown[] } | unknown[]>(
    'textDocument/completion',
    'src/main.ts',
    2,
    8,
    { context: { triggerKind: 1 } },
  );
  const completionItems = Array.isArray(completion) ? completion : (completion?.items ?? []);
  check('completion', completionItems.length > 0, `${completionItems.length} items`);

  await session.stop();
  check('shutdown', session.state === 'stopped');
} finally {
  await rm(root, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`${failures} LSP smoke check(s) failed`);
  process.exit(1);
}
console.log('LSP smoke all ok');
