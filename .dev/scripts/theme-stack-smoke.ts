import {
  BUILTIN_PROFILES,
  EMPTY_PROFILE_STATE,
  ensureBuiltinProfile,
  parseProfileState,
  profileActivationPatch,
  profileFolderFiles,
  profileFromFiles,
  resolveThemedValues,
  stackPatch,
} from '../../packages/client/src/lib/theme-stack';
import { unzipFiles } from '../../packages/client/src/lib/unzip-files';
import { zipFiles } from '../../packages/client/src/lib/zip-files';

let failures = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}`);
  if (!ok) failures++;
};

await Promise.all(BUILTIN_PROFILES.map((p) => ensureBuiltinProfile(p.manifest.id)));
check(
  'builtin profiles present incl. windows-xp',
  BUILTIN_PROFILES.length >= 7 && BUILTIN_PROFILES.some((p) => p.manifest.id === 'windows-xp'),
);
for (const profile of BUILTIN_PROFILES) {
  check(`${profile.manifest.id} has 4 layers`, Object.keys(profile.layers).length >= 4);
}

// Activate VS Code, tweak, switch to Claude: settings are per profile,
// so Claude shows its own values and the tweak returns with VS Code.
const values: Record<string, unknown> = {
  'appearance.sidebarPosition': 'right',
  'appearance.density': 'comfortable',
  'general.language': 'cs',
};
const patch = profileActivationPatch(values, EMPTY_PROFILE_STATE, 'vscode');
check('vscode activation patch', patch !== null);
const afterVscode: Record<string, unknown> = { ...values, ...patch };
check('vscode sidebar left', afterVscode['appearance.sidebarPosition'] === 'left');
check('vscode compact', afterVscode['appearance.density'] === 'compact');
check('first visit inherits language', afterVscode['general.language'] === 'cs');
const tweaked: Record<string, unknown> = { ...afterVscode, 'appearance.density': 'comfortable' };
const state1 = parseProfileState(afterVscode['appearance.profileState']);
const claudePatch = profileActivationPatch(tweaked, state1, 'claude');
const afterClaude: Record<string, unknown> = { ...tweaked, ...claudePatch };
check('claude shows its own density', afterClaude['appearance.density'] === 'spacious');
check('claude accent applied', afterClaude['appearance.accentColor'] === '#d97757');
check('claude light', afterClaude['appearance.theme'] === 'light');
const backPatch = profileActivationPatch(
  afterClaude,
  parseProfileState(afterClaude['appearance.profileState']),
  'vscode',
);
const backInVscode: Record<string, unknown> = { ...afterClaude, ...backPatch };
check('vscode tweak restored on return', backInVscode['appearance.density'] === 'comfortable');

// Mixed stack: vscode layout + claude color.
const mixed = stackPatch(afterClaude, parseProfileState(afterClaude['appearance.profileState']), [
  { profileId: 'vscode', kind: 'layout', enabled: true },
  { profileId: 'claude', kind: 'color', enabled: true },
]);
const mixedValues: Record<string, unknown> = { ...afterClaude, ...mixed };
const effective = resolveThemedValues(
  mixedValues,
  parseProfileState(mixedValues['appearance.profileState']),
);
check('mixed stack layout from vscode', effective['appearance.tabStyle'] === 'pill');
check('mixed stack colour from claude', effective['appearance.accentColor'] === '#d97757');

// Disabled layer does not apply.
const disabled = stackPatch(
  mixedValues,
  parseProfileState(mixedValues['appearance.profileState']),
  [{ profileId: 'vscode', kind: 'layout', enabled: false }],
);
check(
  'disabled layer skipped',
  // Patch reverts stack keys to schema defaults (tabStyle default is
  // also 'pill'); the resolved base must not carry the disabled layer.
  disabled['appearance.tabStyle'] === 'pill' &&
    (disabled['appearance.profileState'] as { base: Record<string, unknown> }).base[
      'appearance.tabStyle'
    ] === undefined,
);

// Zip round-trip + folder parse.
const macos = BUILTIN_PROFILES.find((p) => p.manifest.id === 'macos');
if (!macos) throw new Error('macos missing');
const files = Object.fromEntries(
  Object.entries(profileFolderFiles(macos)).map(([name, text]) => [`macos/${name}`, text]),
);
const unzipped = await unzipFiles(zipFiles(files));
const imported = profileFromFiles(unzipped);
check('zip round-trip', imported?.manifest.id === 'macos' && Boolean(imported.layers.layout));

// VS Code theme import.
const vscodeTheme = profileFromFiles({
  'theme.json': JSON.stringify({
    name: 'My Theme',
    type: 'dark',
    colors: { 'editor.background': '#101010', 'sideBar.background': '#181818' },
  }),
});
check(
  'vscode theme import',
  vscodeTheme?.manifest.id === 'my-theme' &&
    JSON.stringify(vscodeTheme.layers.color?.settings).includes('#101010'),
);

// Smuggled keys are dropped.
const smuggled = profileFromFiles({
  'profile.json': JSON.stringify({ id: 'evil', label: 'Evil', stack: ['layout'] }),
  'layout.json': JSON.stringify({
    kind: 'layout',
    label: 'x',
    settings: { 'general.language': 'xx', 'appearance.density': 'compact' },
  }),
});
check(
  'non-managed keys dropped',
  smuggled !== null &&
    !('general.language' in (smuggled.layers.layout?.settings ?? {})) &&
    smuggled.layers.layout?.settings['appearance.density'] === 'compact',
);

// The shipped builtin set is exactly the resourcepacks under
// .data/resourcepacks/*/profiles — adding or dropping a pack updates
// this list in the same change.
check(
  'builtin profiles are the 8 shipped resourcepacks',
  JSON.stringify(BUILTIN_PROFILES.map((p) => p.manifest.id)) ===
    JSON.stringify([
      'dockflow',
      'vscode',
      'claude',
      'chatgpt',
      'macos',
      'windows',
      'windows-xp',
      'zed',
    ]),
);

if (failures > 0) throw new Error(`${failures} theme-stack smoke failures`);
console.log('theme-stack smoke: all ok');
