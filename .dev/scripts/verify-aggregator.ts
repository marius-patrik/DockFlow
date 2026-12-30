/** CI `Verify` aggregator entry point (`.github/workflows/ci.yml`).
 * Reads the GitHub `needs` context plus the Changes job's docs-only /
 * behind outputs from the environment and exits 1 unless
 * evaluateVerifyAggregator passes — including the app-container smoke
 * job, which is where the smoke suite gates in CI. */
import { evaluateVerifyAggregator } from './verify-aggregator/evaluate-verify-aggregator';

let needs: Record<string, { result?: string }>;
try {
  needs = JSON.parse(process.env.NEEDS ?? '') as Record<string, { result?: string }>;
} catch {
  console.error('::error::Verify aggregator: NEEDS env is not valid JSON');
  process.exit(1);
}
const docsOnly = process.env.DOCS_ONLY === 'true';
const behind = process.env.BEHIND === 'true';
for (const [job, value] of Object.entries(needs)) {
  console.log(`${job}: ${value?.result ?? 'missing'}`);
}
console.log(`docs_only=${docsOnly} behind=${behind}`);

const verdict = evaluateVerifyAggregator({ needs, docsOnly, behind });
if (!verdict.ok) {
  for (const failure of verdict.failures) console.error(`::error::Verify: ${failure}`);
  process.exit(1);
}
console.log('Verify: all shards, named jobs and container smokes green.');
