import { describe, expect, test } from 'bun:test';
import { applyTitleBlockToBoard } from '../../../packages/client/src/lib/kicad/apply-title-block-to-board';
import { applyTitleBlockToSchematic } from '../../../packages/client/src/lib/kicad/apply-title-block-to-schematic';
import {
  emptyBoard,
  parseBoard,
  serializeBoard,
} from '../../../packages/client/src/lib/kicad/board';
import { normalizeRecentProjects } from '../../../packages/client/src/lib/kicad/normalize-recent-projects';
import { projectHomeSummary } from '../../../packages/client/src/lib/kicad/project-home-summary';
import { projectTreeGroups } from '../../../packages/client/src/lib/kicad/project-tree-groups';
import { recentProjectSummary } from '../../../packages/client/src/lib/kicad/recent-project-summary';
import { saveAsTemplate } from '../../../packages/client/src/lib/kicad/save-as-template';
import { scanUserTemplates } from '../../../packages/client/src/lib/kicad/scan-user-templates';
import {
  emptySchematic,
  parseSchematic,
  serializeSchematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import { searchRecentProjects } from '../../../packages/client/src/lib/kicad/search-recent-projects';
import { templateGallery } from '../../../packages/client/src/lib/kicad/template-gallery';
import { templatePreview } from '../../../packages/client/src/lib/kicad/template-preview';
import { titleBlockDiff } from '../../../packages/client/src/lib/kicad/title-block-diff';

describe('kicad project home (slice 41)', () => {
  test('recent: junk-tolerant, dedupe, pinned first, missing recomputed', () => {
    const list = normalizeRecentProjects(
      [
        { path: 'projects/alpha/alpha.kicad_pro', name: '', openedAt: 10 },
        { path: 'projects/beta', name: 'Beta', pinned: true, openedAt: 5 },
        { path: 'projects/alpha/alpha.kicad_pro', name: 'Alpha', openedAt: 20 },
        { path: '', name: 'junk' },
        'junk',
        null,
        { path: 'projects/gone', name: 'Gone', openedAt: 30 },
      ],
      ['projects/alpha/alpha.kicad_pro', 'projects/beta'],
    );
    expect(list.map((entry) => entry.name)).toEqual(['Beta', 'Gone', 'Alpha']);
    expect(list.find((entry) => entry.name === 'Gone')?.missing).toBe(true);
    expect(recentProjectSummary(list)).toEqual({ total: 3, pinned: 1, missing: 1 });
    expect(searchRecentProjects(list, 'alp').map((entry) => entry.name)).toEqual(['Alpha']);
    expect(normalizeRecentProjects('nope')).toEqual([]);
  });

  test('recent: cap holds and pinned survives dedupe', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      path: `p${i}`,
      name: `P${i}`,
      openedAt: i,
      pinned: i === 0,
    }));
    const list = normalizeRecentProjects([...many, { path: 'p0', name: 'P0', openedAt: 99 }]);
    expect(list.length).toBe(20);
    expect(list[0]?.name).toBe('P0');
    expect(list[0]?.pinned).toBe(true);
  });

  test('tree groups sheets/board/libraries/outputs/project', () => {
    const paths = [
      'demo/demo.kicad_pro',
      'demo/demo.kicad_sch',
      'demo/power.kicad_sch',
      'demo/demo.kicad_pcb',
      'demo/Device.kicad_sym',
      'demo/R_0603.kicad_mod',
      'demo/out/demo-F_Cu.gbr',
      'demo/README.md',
      'demo/data.bin',
    ];
    const groups = projectTreeGroups(paths);
    expect(groups.map((group) => group.id)).toEqual([
      'sheets',
      'board',
      'libraries',
      'outputs',
      'project',
      'other',
    ]);
    expect(groups[0]?.entries.length).toBe(2);
    const summary = projectHomeSummary([...paths, paths[0] as string]);
    expect(summary.total).toBe(paths.length);
    expect(summary.hasSchematic && summary.hasBoard && summary.hasProject).toBe(true);
  });

  test('gallery: preview cards, category + search filter', () => {
    const all = templateGallery();
    expect(all.cards.length).toBe(8);
    expect(all.categories.map((entry) => entry.category)).toContain('Arduino shields');
    const hat = templateGallery({ query: 'raspberry' }).cards;
    expect(hat.length).toBe(1);
    expect(hat[0]?.areaMm2).toBe(65 * 56);
    expect(templateGallery({ category: 'Eurocard' }).cards.length).toBe(2);
    const preview = templatePreview(hat[0]?.template as never);
    expect(preview.outline.width).toBeGreaterThan(preview.outline.height);
    expect(preview.holes.length).toBe(4);
    for (const hole of preview.holes) {
      expect(hole.x).toBeGreaterThan(preview.outline.x);
      expect(hole.x).toBeLessThan(preview.outline.x + preview.outline.width);
    }
  });

  test('user templates directory scan: icon/info, errors, duplicates', () => {
    const bundle = saveAsTemplate([{ path: 'mine.kicad_pro', text: '{}' }], {
      name: 'My Sensor',
      description: 'Sensor board',
    }).map((file) => ({ path: `templates/my-sensor/${file.path}`, text: file.text }));
    const scan = scanUserTemplates([
      ...bundle,
      { path: 'templates/broken/template.json', text: '{nope' },
      {
        path: 'templates/dup/template.json',
        text: JSON.stringify({ id: 'blank', name: 'Dup' }),
      },
      { path: 'templates/plain/readme.txt', text: 'hi' },
    ]);
    expect(scan.templates.length).toBe(1);
    expect(scan.templates[0]?.template.name).toBe('My Sensor');
    expect(scan.templates[0]?.hasIcon).toBe(true);
    expect(scan.templates[0]?.hasInfo).toBe(true);
    expect(scan.errors.length).toBe(2);
    const gallery = templateGallery({ userTemplates: scan.templates.map((s) => s.template) });
    expect(gallery.cards.some((card) => card.source === 'user')).toBe(true);
  });

  test('title block applies to schematic and board and round-trips', () => {
    const edit = {
      paper: 'A3',
      portrait: true,
      titleBlock: { title: 'Demo', revision: 'B', company: 'ACME', comments: ['note'] },
    };
    const schematic = applyTitleBlockToSchematic(emptySchematic(), edit);
    expect(schematic.paper).toBe('A3');
    const reparsedSch = parseSchematic(serializeSchematic(schematic));
    expect(reparsedSch.pageSetup.titleBlock.title).toBe('Demo');
    expect(reparsedSch.pageSetup.portrait).toBe(true);

    const board = applyTitleBlockToBoard(emptyBoard(), edit);
    const text = serializeBoard(board);
    expect(text).toContain('(paper "A3" portrait)');
    expect(text).toContain('(title "Demo")');
    const reparsedBoard = parseBoard(text);
    expect(reparsedBoard.pageSetup?.paper).toBe('A3');
    expect(reparsedBoard.pageSetup?.titleBlock.revision).toBe('B');
    expect(reparsedBoard.pageSetup?.titleBlock.comments).toEqual(['note']);

    // Default board stays paper-only (no empty title_block node).
    expect(serializeBoard(emptyBoard())).toContain('(paper "A4")');
    expect(serializeBoard(emptyBoard()).match(/\(title_block/g) ?? []).toEqual([]);

    expect(titleBlockDiff(emptySchematic().pageSetup, schematic.pageSetup).sort()).toEqual([
      'comments',
      'company',
      'paper',
      'portrait',
      'revision',
      'title',
    ]);
  });
});
