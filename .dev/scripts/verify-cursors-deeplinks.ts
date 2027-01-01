/**
 * PLAN rows 88 + 90 verification prep, agent-closable half:
 * two-window diagram-cursor presence over the real BroadcastChannel
 * transport + server relay hub, and the installed-app / web-handler
 * deep-link registration contract as shipped. The live remainder
 * (real windows on the serving host; installed native app + real
 * browser handler prompt) is printed as the named DECISIONS
 * checklist — this script never claims it.
 *
 * Run: bun run verify:cursors-deeplinks
 * Runbook: .agents/requirements/cursors-deeplinks-verification.md
 */
import path from 'node:path';
import { LIVE_REMAINDER, runCursorsDeeplinksHarness } from './cursors-deeplinks-harness';

const root = path.resolve(import.meta.dir, '../..');
const { checks } = await runCursorsDeeplinksHarness(root);

let failures = 0;
for (const { name, ok, detail } of checks) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}
console.log(
  `\n${checks.length - failures}/${checks.length} agent-closable checks passed (PLAN rows 88 + 90 prep).`,
);

console.log('\nLive remainder — DECISIONS, not proven here:');
for (const remainder of LIVE_REMAINDER) {
  console.log(`\nPLAN row ${remainder.planRow}: ${remainder.title}`);
  console.log(`  ${remainder.blocker}`);
  for (const step of remainder.steps) console.log(`  - ${step}`);
}

process.exit(failures === 0 ? 0 : 1);
