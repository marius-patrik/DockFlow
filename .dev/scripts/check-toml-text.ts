import type { ArtefactFinding } from './merge-artefacts';

/** Duplicate TOML section or key: both are parse errors a fused
 * Cargo/config file would otherwise only surface at build time.
 * Array-of-tables (`[[x]]`) legitimately repeats and resets keys. */
export function checkTomlText(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const seen = new Map<string, number>();
  let section = '';
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!.trim();
    if (!raw || raw.startsWith('#')) continue;
    const arrayTable = /^\[\[([^\]]+)\]\]/.exec(raw);
    if (arrayTable) {
      section = `[[${arrayTable[1]!.trim()}]]#${i}`;
      continue;
    }
    const table = /^\[([^\]]+)\]/.exec(raw);
    if (table) {
      section = table[1]!.trim();
      const first = seen.get(`[${section}]`);
      if (first !== undefined)
        findings.push({
          rule: 'duplicate-toml-section',
          path: filePath,
          line: i + 1,
          detail: `duplicate section [${section}] also at line ${first} (fused duplicate?)`,
        });
      else seen.set(`[${section}]`, i + 1);
      continue;
    }
    const key = /^([A-Za-z0-9_-]+(?:\s*\.\s*[A-Za-z0-9_-]+)*)\s*=/.exec(raw);
    if (!key) continue;
    const fullKey = `${section}\n${key[1]!.replace(/\s+/g, '')}`;
    const first = seen.get(fullKey);
    if (first !== undefined)
      findings.push({
        rule: 'duplicate-toml-key',
        path: filePath,
        line: i + 1,
        detail: `duplicate key '${key[1]}' in [${section || 'root'}] also at line ${first} (fused duplicate?)`,
      });
    else seen.set(fullKey, i + 1);
  }
  return findings;
}
