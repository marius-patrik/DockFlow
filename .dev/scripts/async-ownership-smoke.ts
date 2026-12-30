import { accountMirrorKey } from '../../packages/client/src/lib/account-mirror-key';
import { currentAccountEpoch } from '../../packages/client/src/lib/current-account-epoch';
import { isCurrentAccount } from '../../packages/client/src/lib/is-current-account';
import type { VaultRecord } from '../../packages/client/src/lib/keychain-types';
import { useVaultStore } from '../../packages/client/src/lib/keychain-vault';
import { createRevisionedSaveQueue } from '../../packages/client/src/lib/save-queue/create-revisioned-save-queue';
import { setCurrentAccount } from '../../packages/client/src/lib/set-current-account';
import {
  defaultShellLayout,
  isShellElementVisible,
  parseShellLayout,
} from '../../packages/client/src/lib/shell-layout';
import { createRevisionedSaveQueue } from '../../packages/lib/src/save-queue/create-revisioned-save-queue';

let passed = 0;
let failed = 0;
function check(name: string, condition: boolean) {
  if (condition) passed += 1;
  else {
    failed += 1;
    console.error(`FAIL ${name}`);
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

// --- queue: single-flight, coalescing, revisions -----------------------------
{
  const queue = createRevisionedSaveQueue();
  const ran: number[] = [];
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const r1 = queue.enqueue(async () => {
    await gate;
    ran.push(1);
  });
  const r2 = queue.enqueue(async () => {
    ran.push(2);
  });
  const r3 = queue.enqueue(async () => {
    ran.push(3);
  });
  check('revisions monotonic', r1 === 1 && r2 === 2 && r3 === 3);
  await tick();
  check('single-flight: only first running', ran.length === 0 && queue.pending);
  release();
  await queue.flush();
  check('coalesced: superseded revision never ran', ran.join(',') === '1,3');
  check('savedRevision is newest', queue.savedRevision === 3 && !queue.pending);
}

// --- queue: failure does not poison, savedRevision holds ---------------------
{
  const queue = createRevisionedSaveQueue();
  queue.enqueue(async () => {
    throw new Error('boom');
  });
  let rejected = false;
  await queue.flush().catch(() => {
    rejected = true;
  });
  check('flush rejects on failure', rejected && queue.savedRevision === 0);
  queue.enqueue(async () => undefined);
  await queue.flush();
  check('queue recovers after failure', queue.savedRevision === 2);
}

// --- queue: tombstone drops pending, stale completion recognisable -----------
{
  const queue = createRevisionedSaveQueue();
  const ran: string[] = [];
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const r1 = queue.enqueue(async () => {
    await gate;
    ran.push('in-flight');
  });
  queue.enqueue(async () => {
    ran.push('pending');
  });
  queue.invalidate();
  check('tombstone: old revision not current', !queue.isCurrent(r1));
  release();
  await queue.flush();
  check('tombstone: pending dropped', ran.join(',') === 'in-flight');
  check('tombstone: stale completion not saved', queue.savedRevision === 0);
  const r3 = queue.enqueue(async () => {
    ran.push('recreated');
  });
  await queue.flush();
  check('recreate after tombstone saves', queue.isCurrent(r3) && queue.savedRevision === r3);
}

// --- shell layout: deterministic ids ------------------------------------------
{
  const a = defaultShellLayout();
  const b = defaultShellLayout();
  check('default layout identical across regeneration', JSON.stringify(a) === JSON.stringify(b));
  check('default layout shows titlebar', !a.hiddenRegions?.includes('titlebar'));
  check(
    'sidebar toggle at status bar right edge',
    a.regions.statusbar.at(-1)?.elementId === 'sidebar-toggle',
  );
  check(
    'global toolbar visible in default layout (titlebar shown)',
    isShellElementVisible(a, 'toolbar-actions'),
  );
  const header = defaultShellLayout({ omnibarLocation: 'header' });
  check(
    'header seed keeps titlebar + global toolbar visible',
    !header.hiddenRegions?.includes('titlebar') && isShellElementVisible(header, 'toolbar-actions'),
  );
  const header2 = defaultShellLayout({ omnibarLocation: 'header' });
  check('seeded layout identical', JSON.stringify(header) === JSON.stringify(header2));
  const parsed1 = parseShellLayout(JSON.parse(JSON.stringify(a)));
  const parsed2 = parseShellLayout(JSON.parse(JSON.stringify(a)));
  check('parsed layout identical', JSON.stringify(parsed1) === JSON.stringify(parsed2));
  const noIds = {
    version: 3,
    regions: {
      titlebar: [{ elementId: 'menubar' }, { elementId: 'spacer' }, { elementId: 'spacer' }],
      statusbar: [],
      sidebar: [],
    },
  };
  const p1 = parseShellLayout(structuredClone(noIds));
  const p2 = parseShellLayout(structuredClone(noIds));
  check(
    'missing ids derive deterministically',
    JSON.stringify(p1) === JSON.stringify(p2) &&
      // v3 -> v9 migrations place the repo selector after the menubar;
      // every instance (stored or migrated) carries a unique derived id.
      p1?.regions.titlebar.map((i) => i.elementId).join(',') ===
        'menubar,repo-selector,spacer,spacer' &&
      new Set(p1.regions.titlebar.map((i) => i.instanceId)).size === p1.regions.titlebar.length,
  );
}

// --- account epoch --------------------------------------------------------------
{
  const e0 = currentAccountEpoch();
  check('same account keeps epoch', setCurrentAccount(null) === e0);
  const e1 = setCurrentAccount('user-a');
  check('sign-in bumps epoch', e1 === e0 + 1 && isCurrentAccount(e1));
  check('same user keeps epoch', setCurrentAccount('user-a') === e1);
  const e2 = setCurrentAccount('user-b');
  check('switch bumps epoch, old stale', e2 === e1 + 1 && !isCurrentAccount(e1));
  setCurrentAccount(null);
  check('mirror keys per account', accountMirrorKey('x', 'user-a') === 'x:user-a');
  check('mirror key anonymous', accountMirrorKey('x', null) === 'x:anonymous');
}

// --- vault epoch ------------------------------------------------------------------
{
  const vaultA = { id: 'vault-a' } as VaultRecord;
  const vaultB = { id: 'vault-b' } as VaultRecord;
  const store = useVaultStore;
  store.setState({
    status: 'unknown',
    vault: null,
    vaultKey: null,
    records: [],
    items: [],
    epoch: 0,
  });

  store.getState().setVault(vaultA);
  check('setVault lands locked', store.getState().status === 'locked');
  const epochLocked = store.getState().epoch;
  const key = new Uint8Array([1, 2, 3]);
  check('unlock applies in epoch', store.getState().unlock(key, [], epochLocked));
  const epochUnlocked = store.getState().epoch;
  check('unlock bumps epoch', epochUnlocked === epochLocked + 1);

  // Same-id rotation keeps the session.
  store.getState().setVault({ ...vaultA });
  check(
    'same vault id keeps unlocked + key',
    store.getState().status === 'unlocked' && store.getState().vaultKey === key,
  );

  // Upsert in epoch lands; after lock it does not repopulate plaintext.
  const item = {
    record: { id: 'item-1' },
    payload: { password: 'secret' },
  } as never;
  store.getState().upsertItem(item, epochUnlocked);
  check('upsert in epoch lands', store.getState().items.length === 1);
  store.getState().lock();
  check(
    'lock zeroes key, drops plaintext',
    store.getState().vaultKey === null && store.getState().items.length === 0 && key[0] === 0,
  );
  store.getState().upsertItem(item, epochUnlocked);
  check('stale upsert after lock dropped', store.getState().items.length === 0);

  // Slow unlock finishing after lock/vault change is dropped + zeroed.
  const staleKey = new Uint8Array([9, 9]);
  check(
    'stale unlock dropped',
    !store.getState().unlock(staleKey, [], epochUnlocked) && staleKey[0] === 0,
  );

  // Vault change clears key/plaintext/records.
  const key2 = new Uint8Array([4, 5]);
  store.getState().unlock(key2, [item], store.getState().epoch);
  store.getState().setRecords([{ id: 'item-1' } as never]);
  store.getState().setVault(vaultB);
  const after = store.getState();
  check(
    'vault change locks + clears',
    after.status === 'locked' &&
      after.vaultKey === null &&
      after.items.length === 0 &&
      after.records.length === 0 &&
      key2[0] === 0,
  );
  store.getState().setVault(null);
  check('clearing vault lands no-vault', store.getState().status === 'no-vault');
}

console.log(`async-ownership smoke: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
