/**
 * Document §24 verification runner (no server/DB needed):
 *  1. Fixture corpus coverage — every parity section §1–§24 exactly once.
 *  2. Round-trip diff harness — fixture Markdown -> docx (pandoc) ->
 *     Markdown -> docx; both docx files unzipped and XML-diffed part
 *     by part; expected text markers must survive.
 *  3. Named-verification audit — checked parity boxes without named
 *     evidence are listed (report, not a hard fail: pre-existing
 *     annotations are follow-up, new flips must name evidence).
 *
 * Run: bun run .dev/scripts/document-verification.ts [--fixture <id>]
 */
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { auditParityChecklist } from '../../packages/client/src/lib/document/audit-parity-checklist';
import { diffXmlParts } from '../../packages/client/src/lib/document/diff-xml-parts';
import { extractXmlText } from '../../packages/client/src/lib/document/extract-xml-text';
import { fixtureCoverage } from '../../packages/client/src/lib/document/fixture-coverage';
import { missingMarkers } from '../../packages/client/src/lib/document/missing-markers';
import { FIXTURE_CORPUS } from '../../packages/client/src/lib/document/verification';
import { pandocConvert } from '../../packages/server/src/document-tools';

let failures = 0;
function check(label: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

async function docxParts(bytes: Buffer): Promise<Record<string, string>> {
  const zip = await JSZip.loadAsync(bytes);
  const parts: Record<string, string> = {};
  for (const [name, entry] of Object.entries(zip.files)) {
    if (!entry.dir) parts[name] = await entry.async('string');
  }
  return parts;
}

const coverage = fixtureCoverage();
check(
  'fixture corpus covers §1–§24 exactly once',
  coverage.complete,
  `${coverage.coveredSections.length}/${coverage.totalSections} sections, ${coverage.fixtureCount} fixtures`,
);

const onlyIndex = process.argv.indexOf('--fixture');
const only = onlyIndex >= 0 ? process.argv[onlyIndex + 1] : undefined;
const fixtures = only ? FIXTURE_CORPUS.filter((item) => item.id === only) : FIXTURE_CORPUS;
if (only && fixtures.length === 0) {
  console.error(`unknown fixture: ${only}`);
  process.exit(2);
}

for (const item of fixtures) {
  const firstDocx = await pandocConvert({
    from: 'markdown',
    to: 'docx',
    input: Buffer.from(item.source),
  });
  const backToMarkdown = await pandocConvert({ from: 'docx', to: 'markdown', input: firstDocx });
  const secondDocx = await pandocConvert({
    from: 'markdown',
    to: 'docx',
    input: backToMarkdown,
  });
  const [before, after] = await Promise.all([docxParts(firstDocx), docxParts(secondDocx)]);
  const diff = diffXmlParts(before, after);
  const documentText = extractXmlText(after['word/document.xml'] ?? '');
  const lost = missingMarkers(item, documentText);
  check(
    `${item.id} round-trip markers survive`,
    lost.length === 0,
    lost.length
      ? `lost: ${lost.join(', ')}`
      : `similarity ${diff.similarity.toFixed(2)}, changed parts: ${diff.changedParts.join(', ') || 'none'}`,
  );
}

const checklist = await readFile(
  new URL('../../.agents/notes/requirements/document.md', import.meta.url),
  'utf8',
);
const audit = auditParityChecklist(checklist);
console.log(
  `parity checklist: ${audit.checked} checked / ${audit.open} open; ${audit.unnamed.length} checked without named verification`,
);
for (const line of audit.unnamed.slice(0, 10)) console.log(`  unnamed: ${line}`);

console.log(
  failures === 0 ? 'document verification: PASS' : `document verification: ${failures} FAIL`,
);
process.exit(failures === 0 ? 0 : 1);
