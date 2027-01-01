import { describe, expect, test } from 'bun:test';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import {
  GENERATED_INDEX_END,
  GENERATED_INDEX_START,
  parseDocEntry,
  renderAgentsIndex,
  renderDecisionsIndex,
  renderDocIndexes,
  renderGroupedIndex,
  renderSkillsIndex,
  spliceGeneratedIndex,
} from '../../scripts/generate-doc-indexes';

const root = path.resolve(import.meta.dir, '../../..');
// Rendered once: reading every indexed document is the slow part.
const renderedRoot = renderDocIndexes(root);

describe('generated doc indexes', () => {
  test('the checked-in indexes match their directories', () => {
    const rendered = renderedRoot;
    expect(rendered.size).toBeGreaterThan(0);
    for (const [relative, content] of rendered) {
      expect(readFileSync(path.join(root, relative), 'utf8')).toBe(content);
    }
  });

  test('every requirements file is linked from the generated index', () => {
    const requirements = renderedRoot.get('.agents/requirements/README.md') ?? '';
    expect(requirements).not.toBe('');
    const block = requirements.slice(
      requirements.indexOf(GENERATED_INDEX_START),
      requirements.indexOf(GENERATED_INDEX_END),
    );
    const files = readdirSync(path.join(root, '.agents/requirements')).filter(
      (file) => file.endsWith('.md') && file !== 'README.md',
    );
    expect(block).toContain(`${files.length} documents`);
    for (const file of files) expect(block).toContain(`](${file})`);
    // The drift this gate exists for: oauth-grants.md existed while
    // the hand index understated the count and never linked it.
    expect(existsSync(path.join(root, '.agents/requirements/oauth-grants.md'))).toBe(true);
    expect(block).toContain('[oauth-grants.md](oauth-grants.md)');
  });

  test('frontmatter title and status win over the H1', () => {
    const entry = parseDocEntry(
      'oauth-grants.md',
      '---\ntitle: OAuth grants\nstatus: implemented\n---\n\n# Other\n',
    );
    expect(entry.title).toBe('OAuth grants');
    expect(renderGroupedIndex([entry])).toContain(
      '- [oauth-grants.md](oauth-grants.md) — OAuth grants — status: implemented',
    );
  });

  test('req id carriers on the H1 are not copied into the index', () => {
    const entry = parseDocEntry('agent.md', '# Agent requirements <!-- req:agent-0001 -->\n');
    expect(entry.title).toBe('Agent requirements');
    const rendered = renderGroupedIndex([entry]);
    expect(rendered).toContain('- [agent.md](agent.md) — Agent requirements');
    expect(rendered).toBe(
      '1 documents, generated from this directory.\n\n### agent (1)\n\n- [agent.md](agent.md) — Agent requirements',
    );
  });

  test('grouped index derives family counts from file names', () => {
    const entries = [
      parseDocEntry('music-app.md', '# Music app\n'),
      parseDocEntry('music-privacy.md', '# Music privacy\n'),
      parseDocEntry('lsp.md', '# LSP\n'),
    ];
    const rendered = renderGroupedIndex(entries);
    expect(rendered).toContain('3 documents, generated from this directory.');
    expect(rendered).toContain('### music (2)');
    expect(rendered).toContain('### lsp (1)');
  });

  test('decisions index derives status and amendment from the ADR body', () => {
    const entry = parseDocEntry(
      '0001-x.md',
      '# ADR-0001: X\n\nStatus: Accepted 2026-12-27. Contract: y.\n\n## Amendment (2026-12-29)\n',
    );
    expect(renderDecisionsIndex([entry])).toBe(
      '- [ADR-0001: X](0001-x.md) — Accepted 2026-12-27 — amended 2026-12-29',
    );
  });

  test('skills and agents indexes derive from frontmatter and body', () => {
    const skill = parseDocEntry(
      'evidence.md',
      '---\ntitle: Evidence\n---\n\n# Evidence\n\nEvery claim carries proof. More detail.\n',
    );
    expect(renderSkillsIndex([skill])).toContain(
      '| [evidence](evidence.md) | Evidence | Every claim carries proof. |',
    );
    const role = parseDocEntry(
      'planning.md',
      '---\ntitle: Planning agent\nrole: defines done\n---\n\n# Planning\n\nSkills: [evidence](../skills/evidence.md).\n\n## Purpose\n',
    );
    expect(renderAgentsIndex([role])).toContain(
      '| [planning](planning.md) | Planning agent | defines done | [evidence](../skills/evidence.md) |',
    );
  });

  test('splice preserves prose outside the markers and fails closed without them', () => {
    const current = `before\n${GENERATED_INDEX_START}\nold\n${GENERATED_INDEX_END}\nafter\n`;
    expect(spliceGeneratedIndex('x/README.md', current, 'new')).toBe(
      `before\n${GENERATED_INDEX_START}\n\nnew\n\n${GENERATED_INDEX_END}\nafter\n`,
    );
    expect(() => spliceGeneratedIndex('x/README.md', 'no markers\n', 'new')).toThrow(
      'x/README.md: missing',
    );
  });

  test('a deleted index directory is skipped, not recreated', () => {
    // Under the repo root, not os.tmpdir(): /tmp is a small tmpfs here.
    const dir = mkdtempSync(path.join(root, '.tmp-doc-indexes-'));
    try {
      mkdirSync(path.join(dir, '.agents/skills'), { recursive: true });
      writeFileSync(
        path.join(dir, '.agents/skills/README.md'),
        `# Skills\n\n${GENERATED_INDEX_START}\n${GENERATED_INDEX_END}\n`,
      );
      writeFileSync(
        path.join(dir, '.agents/skills/evidence.md'),
        '---\ntitle: Evidence\n---\n\n# Evidence\n\nProof.\n',
      );
      const rendered = renderDocIndexes(dir);
      expect([...rendered.keys()]).toEqual(['.agents/skills/README.md']);
      expect(rendered.get('.agents/skills/README.md')).toContain('[evidence](evidence.md)');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
