import { describe, expect, test } from 'bun:test';
import { addRecentProject } from '../../../packages/client/src/lib/kicad/add-recent-project';
import { checkArchiveEntries } from '../../../packages/client/src/lib/kicad/check-archive-entries';
import { clearRecentProjects } from '../../../packages/client/src/lib/kicad/clear-recent-projects';
import { instantiateTemplate } from '../../../packages/client/src/lib/kicad/instantiate-template';
import { markRecentMissing } from '../../../packages/client/src/lib/kicad/mark-recent-missing';
import { parseUserTemplate } from '../../../packages/client/src/lib/kicad/parse-user-template';
import { BUILTIN_TEMPLATES } from '../../../packages/client/src/lib/kicad/project-templates';
import { removeRecentProject } from '../../../packages/client/src/lib/kicad/remove-recent-project';
import { safeArchivePath } from '../../../packages/client/src/lib/kicad/safe-archive-path';
import { saveAsTemplate } from '../../../packages/client/src/lib/kicad/save-as-template';
import { templateBoard } from '../../../packages/client/src/lib/kicad/template-board';
import { templateById } from '../../../packages/client/src/lib/kicad/template-by-id';
import { templatesByCategory } from '../../../packages/client/src/lib/kicad/templates-by-category';
import { toggleRecentPin } from '../../../packages/client/src/lib/kicad/toggle-recent-pin';

describe('kicad project templates', () => {
  test('built-in gallery covers shield, HAT, Eurocard and fab categories', () => {
    const categories = templatesByCategory().map((group) => group.category);
    expect(categories).toContain('Arduino shields');
    expect(categories).toContain('Raspberry Pi HATs');
    expect(categories).toContain('Eurocard');
    expect(categories).toContain('Fab presets');
    const builtinTemplatesIds = BUILTIN_TEMPLATES.map((entry) => entry.id);
    expect(new Set(builtinTemplatesIds).size).toBe(builtinTemplatesIds.length);
    expect([...builtinTemplatesIds].sort()).toEqual([
      'arduino-uno-shield',
      'blank',
      'eurocard-100x160',
      'eurocard-100x80',
      'fab-2layer-08',
      'fab-2layer-16',
      'fab-4layer-16',
      'raspberry-pi-hat',
    ]);
  });

  test('template board carries outline, thickness and rules', () => {
    const hat = templateBoard(templateById('raspberry-pi-hat'));
    const outline = hat.graphics.find((graphic) => graphic.layer === 'Edge.Cuts');
    expect(outline?.end).toEqual([65, 56]);
    const thin = templateBoard(templateById('fab-2layer-08'));
    expect(thin.thickness).toBe(0.8);
    const four = templateBoard(templateById('fab-4layer-16'));
    expect(four.layers.map((layer) => layer.name)).toContain('In1.Cu');
    expect(four.setup.clearance).toBe(0.1);
  });

  test('instantiation emits a full project with variables substituted', () => {
    const files = instantiateTemplate(templateById('raspberry-pi-hat'), 'my hat', {
      VENDOR: 'Acme',
      REVISION: 'B',
    });
    expect(files.map((file) => file.path)).toEqual([
      'my_hat.kicad_pro',
      'my_hat.kicad_prl',
      'my_hat.kicad_sch',
      'my_hat.kicad_pcb',
      'README.md',
    ]);
    const readme = files.find((file) => file.path === 'README.md')?.text ?? '';
    expect(readme).toContain('my_hat');
    expect(readme).toContain('Acme');
    expect(readme).toContain('revision B');
    const pro = JSON.parse(files[0]?.text ?? '{}') as {
      text_variables: Record<string, string>;
      net_settings: { classes: Array<{ clearance: number }> };
    };
    expect(pro.text_variables.TITLE).toBe('my_hat HAT');
    expect(pro.net_settings.classes[0]?.clearance).toBe(0.2);
    expect(files[3]?.text).toContain('Edge.Cuts');
  });

  test('save-as-template round-trips through the manifest', () => {
    const files = saveAsTemplate(instantiateTemplate(templateById('blank'), 'demo'), {
      name: 'My Template',
      description: 'A <demo> template',
    });
    expect(files.map((file) => file.path)).toContain('meta/info.html');
    expect(files.map((file) => file.path)).toContain('icon.svg');
    const info = files.find((file) => file.path === 'meta/info.html')?.text ?? '';
    expect(info).toContain('&lt;demo&gt;');
    const manifest = files.find((file) => file.path === 'template.json')?.text ?? '';
    const parsed = parseUserTemplate(manifest);
    expect(parsed.id).toBe('my-template');
    expect(parsed.name).toBe('My Template');
  });
});

describe('kicad recent projects', () => {
  test('add dedupes, pin survives clear, missing is marked', () => {
    let list = addRecentProject([], { path: '/a/a.kicad_pro', name: 'a' }, 1);
    list = addRecentProject(list, { path: '/b/b.kicad_pro', name: 'b' }, 2);
    list = addRecentProject(list, { path: '/a/a.kicad_pro', name: 'a' }, 3);
    expect(list).toHaveLength(2);
    expect(list[0]?.path).toBe('/a/a.kicad_pro');
    list = toggleRecentPin(list, '/b/b.kicad_pro');
    expect(list[0]?.path).toBe('/b/b.kicad_pro');
    expect(clearRecentProjects(list).map((item) => item.path)).toEqual(['/b/b.kicad_pro']);
    const marked = markRecentMissing(list, ['/b/b.kicad_pro']);
    expect(marked.find((item) => item.path === '/a/a.kicad_pro')?.missing).toBe(true);
    expect(removeRecentProject(list, '/a/a.kicad_pro')).toHaveLength(1);
  });
});

describe('kicad archive safety', () => {
  test('unsafe paths are refused, safe paths normalised', () => {
    expect(safeArchivePath('../evil.txt')).toBeNull();
    expect(safeArchivePath('/abs.txt')).toBeNull();
    expect(safeArchivePath('C:/evil.txt')).toBeNull();
    expect(safeArchivePath('a\\b.txt')).toBeNull();
    expect(safeArchivePath('./meta//info.html')).toBe('meta/info.html');
  });

  test('entry set caps and duplicates are reported', () => {
    expect(checkArchiveEntries([{ path: 'a.kicad_pro', bytes: 10 }]).ok).toBe(true);
    const bad = checkArchiveEntries([
      { path: 'a.txt', bytes: 1 },
      { path: './a.txt', bytes: 1 },
      { path: '../x', bytes: 1 },
    ]);
    expect(bad.ok).toBe(false);
    expect(bad.errors.length).toBe(2);
  });
});
