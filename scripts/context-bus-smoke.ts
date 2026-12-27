import {
  capContextItems,
  isSensitiveContextItem,
  makeContextItem,
  renderContextItems,
} from '../src/lib/context-bus-core';

let failures = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}`);
  if (!ok) failures++;
};

const big = makeContextItem({
  kind: 'file',
  label: 'big.ts',
  source: { panelId: 'files', targetType: 'file' },
  ref: { path: 'src/big.ts' },
  body: 'x'.repeat(200_000),
  language: 'typescript',
});
const [capped] = capContextItems([big]);
check('item cap 64KiB', new TextEncoder().encode(capped.body).length <= 64 * 1024);
check('truncated set', Boolean(capped.truncated));
check(
  'render header+fence',
  renderContextItems([capped]).includes('### Context: big.ts (src/big.ts) [file]'),
);
const many = capContextItems(
  Array.from({ length: 8 }, (_, i) =>
    makeContextItem({
      kind: 'text',
      label: `t${i}`,
      source: { panelId: 'chat', targetType: 'chat-message' },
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
if (failures) process.exit(1);
console.log('context-bus smoke: all ok');
