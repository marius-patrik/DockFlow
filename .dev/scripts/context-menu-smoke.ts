import { customizeContextActions } from '../../packages/client/src/lib/customize-context-actions';
import { fillContextTemplate } from '../../packages/client/src/lib/fill-context-template';
import { mergeContextMenuConfigs } from '../../packages/client/src/lib/merge-context-menu-configs';
import { parseContextMenuConfig } from '../../packages/client/src/lib/parse-context-menu-config';
import type { ToolbarAction } from '../../packages/client/src/lib/toolbar';

let passed = 0;
let failed = 0;
function check(name: string, condition: boolean) {
  if (condition) passed += 1;
  else {
    failed += 1;
    console.error(`FAIL ${name}`);
  }
}

const actions: ToolbarAction[] = [
  { id: 'file.open', label: 'Open' },
  { id: 'file.rename', label: 'Rename' },
  { id: 'file.delete', label: 'Delete', group: 'Panel' },
  { id: 'custom:git', label: 'Git status' },
];

const config = parseContextMenuConfig({
  version: 1,
  targets: {
    '*': { hidden: ['file.delete'] },
    file: {
      order: ['custom:git', 'file.open'],
      labels: { 'file.rename': 'Rename…' },
      groups: { 'file.rename': 'Edit' },
    },
  },
  customActions: [
    { id: 'git', label: 'Git status', kind: 'shell', value: 'git status', targets: ['file'] },
    { id: 'bad', label: '', kind: 'shell', value: 'x' },
    { id: 'bad2', label: 'X', kind: 'nope', value: 'x' },
  ],
});

check('invalid custom actions dropped', config.customActions.length === 1);
const customized = customizeContextActions(actions, 'file', config);
check('hidden via * scope', !customized.some((a) => a.id === 'file.delete'));
check('order applied', customized[0]?.id === 'custom:git' && customized[1]?.id === 'file.open');
check(
  'rename + regroup',
  customized.find((a) => a.id === 'file.rename')?.label === 'Rename…' &&
    customized.find((a) => a.id === 'file.rename')?.group === 'Edit',
);
check(
  'other scope unaffected by file order',
  customizeContextActions(actions, 'folder', config)[0]?.id === 'file.open',
);

const merged = mergeContextMenuConfigs(config, {
  version: 1,
  targets: { file: { labels: { 'file.open': 'Open it' } } },
  customActions: [
    { id: 'git', label: 'GS', kind: 'shell', value: 'git status -sb', targets: ['file'] },
  ],
});
check(
  'merge: top label wins, base kept',
  merged.targets.file?.labels?.['file.open'] === 'Open it' &&
    merged.targets.file?.labels?.['file.rename'] === 'Rename…',
);
check('merge: custom action replaced by id', merged.customActions[0]?.label === 'GS');

check(
  'template fill',
  fillContextTemplate('cat {path} # {label}', { path: 'a/b.ts' }, 'b.ts') === 'cat a/b.ts # b.ts',
);
check('garbage parses empty', parseContextMenuConfig('nope').customActions.length === 0);

console.log(`context-menu smoke: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
