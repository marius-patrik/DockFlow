import type { AltFinding, DocShape } from './accessibility';
import { nodeAlt } from './accessibility-node-alt';
import { nodeDecorative } from './accessibility-node-decorative';
import type { VectorNode } from './model';

export function altTextAudit(doc: DocShape): {
  total: number;
  withAlt: number;
  decorative: number;
  missing: number;
  findings: AltFinding[];
} {
  const findings: AltFinding[] = [];
  let total = 0;
  let withAlt = 0;
  let decorative = 0;
  const seenAlt = new Map<string, string>();
  const visit = (node: VectorNode) => {
    total++;
    const alt = nodeAlt(node);
    const isDecorative = nodeDecorative(node);
    if (isDecorative) decorative++;
    if (alt) withAlt++;
    if (isDecorative && alt)
      findings.push({
        id: node.id,
        severity: 'warning',
        code: 'decorative-with-alt',
        message: `"${node.name}" is decorative but has alt text; screen readers will skip it.`,
      });
    if (!isDecorative && !alt && (node.kind === 'image' || node.kind === 'group'))
      findings.push({
        id: node.id,
        severity: 'error',
        code: 'missing-alt',
        message: `"${node.name}" (${node.kind}) has no alt text.`,
      });
    if (alt && /^(image|picture|photo|graphic|obrázek|obrázok) of\b/i.test(alt))
      findings.push({
        id: node.id,
        severity: 'warning',
        code: 'redundant-alt',
        message: `Alt text for "${node.name}" starts redundantly; describe the content directly.`,
      });
    if (alt && /\.(png|jpe?g|svg|gif|webp|ai|psd)$/i.test(alt))
      findings.push({
        id: node.id,
        severity: 'warning',
        code: 'filename-alt',
        message: `Alt text for "${node.name}" looks like a filename.`,
      });
    if (alt.length > 150)
      findings.push({
        id: node.id,
        severity: 'warning',
        code: 'long-alt',
        message: `Alt text for "${node.name}" is ${alt.length} characters; keep under 150 or use a description.`,
      });
    if (alt) {
      const key = alt.toLowerCase();
      const prior = seenAlt.get(key);
      if (prior && prior !== node.id)
        findings.push({
          id: node.id,
          severity: 'warning',
          code: 'duplicate-alt',
          message: `Alt text for "${node.name}" duplicates another object.`,
        });
      else seenAlt.set(key, node.id);
    }
    if (node.kind === 'group') for (const child of node.children) visit(child);
  };
  for (const node of doc.nodes ?? []) visit(node);
  for (const board of doc.artboards ?? []) {
    if (!board.altText?.trim())
      findings.push({
        id: board.id,
        severity: 'warning',
        code: 'artboard-missing-alt',
        message: `Artboard "${board.name}" has no alt text for export tagging.`,
      });
  }
  return {
    total,
    withAlt,
    decorative,
    missing: findings.filter((f) => f.code === 'missing-alt').length,
    findings,
  };
}
