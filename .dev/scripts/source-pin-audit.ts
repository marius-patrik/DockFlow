import { auditSourcePinFiles } from './audit-source-pin-files';

import { auditSourcePinFiles } from './audit-source-pin-files';

export interface SourcePinFile {
  path: string;
  snippetPins: number;
  absenceAssertions: number;
  scannerGate: boolean;
}

export interface SourcePinAudit {
  files: SourcePinFile[];
  totals: {
    files: number;
    filesWithPins: number;
    snippetPins: number;
    absenceAssertions: number;
    scannerGates: number;
  };
}

export interface StripCursor {
  i: number;
  out: string;
}

export const IDENT = '[A-Za-z_$][\\w$]*';

if (import.meta.main) {
  const { readdirSync, readFileSync } = await import('node:fs');
  const path = await import('node:path');
  const root = path.resolve(import.meta.dir, '../..');
  const dir = path.join(root, '.dev/tests/unit');
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.test.ts'))
    .sort()
    .map((name) => ({
      path: `.dev/tests/unit/${name}`,
      text: readFileSync(path.join(dir, name), 'utf8'),
    }));
  const audit = auditSourcePinFiles(files);
  console.log(JSON.stringify(audit, null, 2));
  // Zero gate: absence assertions assert the exact positive result
  // instead (AGENTS.md, Tests prove what the app does).
  if (process.argv.includes('--gate') && audit.totals.absenceAssertions > 0) {
    console.error(
      `absence-assertion gate: ${audit.totals.absenceAssertions} absence assertion(s); assert the exact positive result`,
    );
    process.exit(1);
  }
}
