/** Smoke: setup.status item builder (.agents/notes/requirements/setup-state.md). */
import { buildSetupItems, type SetupFacts } from '../../packages/server/src/setup';

let failures = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) failures++;
}

const base: SetupFacts = {
  signedIn: false,
  githubConnected: null,
  gatewayUp: false,
  providerKeyPresent: false,
  browserAssetsPresent: true,
  vaultExists: null,
  lastBackupAt: null,
  providers: { github: false, google: false, apple: false },
};

const signedOut = buildSetupItems(base);
check('seven items', signedOut.length === 7);
check('signed-out account needs attention', signedOut[0]?.state === 'attention');
check('signed-out account action is sign-in', signedOut[0]?.action?.kind === 'sign-in');
check('signed-out github unknown', signedOut.find((i) => i.id === 'github')?.state === 'unknown');
check('gateway down is attention', signedOut.find((i) => i.id === 'agent')?.state === 'attention');
check('no backup is attention', signedOut.find((i) => i.id === 'backup')?.state === 'attention');

const allOk = buildSetupItems({
  signedIn: true,
  githubConnected: true,
  gatewayUp: true,
  providerKeyPresent: true,
  browserAssetsPresent: true,
  vaultExists: true,
  lastBackupAt: '2026-12-27T00:00:00.000Z',
  providers: { github: false, google: true, apple: false },
});
check('all-ok has zero attention', allOk.filter((i) => i.state === 'attention').length === 0);

const noKey = buildSetupItems({ ...base, signedIn: true, gatewayUp: true });
check(
  'gateway up without key names env vars, no values',
  (noKey.find((i) => i.id === 'agent')?.detail.includes('OPENAI_API_KEY') ?? false) &&
    noKey.find((i) => i.id === 'agent')?.state === 'attention',
);

if (failures) process.exit(1);
console.log('setup-status smoke: all ok');
