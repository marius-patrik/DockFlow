import { describe, expect, test } from 'bun:test';
import { autosaveDue } from '../../../packages/client/src/lib/kicad/autosave-due';
import { autosavePath } from '../../../packages/client/src/lib/kicad/autosave-path';
import { changeLogFromRuns } from '../../../packages/client/src/lib/kicad/change-log-from-runs';
import { embeddedFiles } from '../../../packages/client/src/lib/kicad/embedded-files';
import { externalChangeState } from '../../../packages/client/src/lib/kicad/external-change-state';
import { hashProjectText } from '../../../packages/client/src/lib/kicad/hash-project-text';
import { lockPresence } from '../../../packages/client/src/lib/kicad/lock-presence';
import { makeSnapshot } from '../../../packages/client/src/lib/kicad/make-snapshot';
import { mergePathVariables } from '../../../packages/client/src/lib/kicad/merge-path-variables';
import { normalizeAutosavePolicy } from '../../../packages/client/src/lib/kicad/normalize-autosave-policy';
import { openModeFor } from '../../../packages/client/src/lib/kicad/open-mode-for';
import { planBackup } from '../../../packages/client/src/lib/kicad/plan-backup';
import { planLegacyMigration } from '../../../packages/client/src/lib/kicad/plan-legacy-migration';
import { planNewProject } from '../../../packages/client/src/lib/kicad/plan-new-project';
import { planSaveAll } from '../../../packages/client/src/lib/kicad/plan-save-all';
import { planSaveAs } from '../../../packages/client/src/lib/kicad/plan-save-as';
import { planSnapshotRestore } from '../../../packages/client/src/lib/kicad/plan-snapshot-restore';
import { projectNotes } from '../../../packages/client/src/lib/kicad/project-notes';
import { recoveryOffers } from '../../../packages/client/src/lib/kicad/recovery-offers';
import { revisionDiff } from '../../../packages/client/src/lib/kicad/revision-diff';
import { sanitizeProjectName } from '../../../packages/client/src/lib/kicad/sanitize-project-name';
import { saveCopyPath } from '../../../packages/client/src/lib/kicad/save-copy-path';

describe('new project wizard', () => {
  test('sanitises names and plans the file set', () => {
    expect(sanitizeProjectName('My Board! v2')).toBe('My_Board_v2');
    const plan = planNewProject({ name: 'sensor', location: 'projects', templateId: 'blank' });
    expect(plan.ok).toBe(true);
    expect(plan.directory).toBe('projects/sensor');
    expect(plan.files).toContain('projects/sensor/sensor.kicad_sch');
    expect(plan.files).toContain('projects/sensor/fp-lib-table');
  });

  test('rejects absolute locations, unknown templates and collisions', () => {
    const plan = planNewProject({
      name: 'x',
      location: '/etc',
      templateId: 'nope',
      existingPaths: ['/etc/x/x.kicad_pro'],
    });
    expect(plan.ok).toBe(false);
    expect(plan.errors.length).toBe(3);
  });
});

describe('save planning', () => {
  test('save all skips clean and read-only documents', () => {
    const plan = planSaveAll([
      { path: 'a.kicad_sch', kind: 'schematic', dirty: true },
      { path: 'a.kicad_pcb', kind: 'board', dirty: false },
      { path: 'lib.kicad_sym', kind: 'symbol-library', dirty: true, readOnly: true },
    ]);
    expect(plan.toSave).toEqual(['a.kicad_sch']);
    expect(plan.blockedReadOnly).toEqual(['lib.kicad_sym']);
  });

  test('save as renames project files and relinks library tables', () => {
    const plan = planSaveAs(
      [
        { path: 'old/old.kicad_pro', text: '{"meta":{"filename":"old.kicad_pro"}}' },
        { path: 'old/old.kicad_sch', text: '(kicad_sch)' },
        {
          path: 'old/sym-lib-table',
          text: '(sym_lib_table (lib (name "Local") (uri "/home/u/old/libs/Local.kicad_sym")))',
        },
      ],
      'old',
      'new board',
      'projects',
    );
    expect(plan.name).toBe('new_board');
    expect(plan.files.map((file) => file.path)).toContain('projects/new_board/new_board.kicad_sch');
    expect(plan.files[0]?.text).toContain('"filename": "new_board.kicad_pro"');
    expect(plan.files[2]?.text).toContain('${KIPRJMOD}/libs/Local.kicad_sym');
    expect(plan.relinked).toEqual(['sym-lib-table']);
  });

  test('save a copy avoids collisions', () => {
    expect(saveCopyPath('p/a.kicad_sch')).toBe('p/a-copy.kicad_sch');
    expect(saveCopyPath('p/a.kicad_sch', ['p/a-copy.kicad_sch'])).toBe('p/a-copy-2.kicad_sch');
  });
});

describe('autosave, backups, recovery', () => {
  test('policy normalisation clamps intervals', () => {
    const policy = normalizeAutosavePolicy({ enabled: true, intervalMinutes: { board: 999 } });
    expect(policy.intervalMinutes.board).toBe(120);
    expect(normalizeAutosavePolicy('junk').enabled).toBe(true);
    expect(normalizeAutosavePolicy({ enabled: false }).enabled).toBe(false);
  });

  test('due documents honour per-kind intervals', () => {
    const now = 1_000_000_000;
    const due = autosaveDue(
      { enabled: true, intervalMinutes: { default: 5, board: 1 } },
      [
        { path: 'a.kicad_sch', kind: 'schematic', dirty: true, lastAutosaveAt: now - 4 * 60_000 },
        { path: 'a.kicad_pcb', kind: 'board', dirty: true, lastAutosaveAt: now - 2 * 60_000 },
        { path: 'b.kicad_pcb', kind: 'board', dirty: false, lastAutosaveAt: 0 },
      ],
      now,
    );
    expect(due).toEqual(['a.kicad_pcb']);
    expect(autosavePath('p/a.kicad_sch')).toBe('p/~a.kicad_sch');
  });

  test('backup rotation keeps the newest N', () => {
    const plan = planBackup(
      'p/a.kicad_pcb',
      ['p/a.kicad_pcb.bak-20260101-000000', 'p/a.kicad_pcb.bak-20260102-000000'],
      2,
      new Date('2026-01-03T10:20:30Z'),
    );
    expect(plan.create).toBe('p/a.kicad_pcb.bak-20260103-102030');
    expect(plan.prune).toEqual(['p/a.kicad_pcb.bak-20260101-000000']);
  });

  test('recovery offered only when autosave is newer and differs', () => {
    const offers = recoveryOffers([
      { path: 'a.kicad_sch', savedAt: 100, autosaveAt: 200, savedHash: 'aa', autosaveHash: 'bb' },
      { path: 'b.kicad_sch', savedAt: 300, autosaveAt: 200, savedHash: 'aa', autosaveHash: 'bb' },
      { path: 'c.kicad_sch', savedAt: 100, autosaveAt: 200, savedHash: 'aa', autosaveHash: 'aa' },
    ]);
    expect(offers.map((offer) => offer.offer)).toEqual([true, false, false]);
  });
});

describe('external change + open mode', () => {
  test('clean reloads, dirty prompts, deletion handled', () => {
    const saved = '(kicad_sch (version 20231120))';
    const doc = {
      path: 'a.kicad_sch',
      kind: 'schematic' as const,
      dirty: false,
      savedHash: hashProjectText(saved),
    };
    expect(externalChangeState(doc, saved).state).toBe('unchanged');
    expect(externalChangeState(doc, `${saved} `).state).toBe('changed-clean');
    expect(externalChangeState({ ...doc, dirty: true }, `${saved} `)).toEqual({
      state: 'changed-dirty-conflict',
      prompt: true,
    });
    expect(externalChangeState({ ...doc, dirty: true }, null).state).toBe('deleted-dirty');
  });

  test('outside the workspace is read-only', () => {
    expect(openModeFor('/home/u/proj/a.kicad_sch', '/home/u/proj')).toBe('read-write');
    expect(openModeFor('/etc/a.kicad_sch', '/home/u/proj')).toBe('read-only');
    expect(openModeFor('proj/a.kicad_sch', '')).toBe('read-write');
  });
});

describe('legacy migration', () => {
  test('libraries convert, geometry files get guidance', () => {
    const lib = [
      'EESchema-LIBRARY Version 2.4',
      'DEF R R 0 40 N N 1 F N',
      'F0 "R" 0 100 50 H V C CNN',
      'F1 "R" 0 -100 50 H V C CNN',
      'DRAW',
      'X ~ 1 -200 0 100 R 50 50 1 1 P',
      'X ~ 2 200 0 100 L 50 50 1 1 P',
      'ENDDRAW',
      'ENDDEF',
      'End Library',
    ].join('\n');
    const migration = planLegacyMigration([
      { path: 'device.lib', text: lib },
      { path: 'old.sch', text: 'EESchema Schematic' },
      { path: 'old.pro', text: 'update=...' },
      { path: 'notes.dcm', text: '#CMP' },
    ]);
    expect(migration.converted).toBe(1);
    expect(migration.guidance).toBe(3);
    const converted = migration.entries[0];
    expect(converted?.target).toBe('device.kicad_sym');
    expect(converted?.text).toContain('kicad_symbol_lib');
    expect(migration.entries[1]?.target).toBe('old.kicad_sch');
  });
});

describe('variables, embedded files, notes', () => {
  test('project path variables shadow globals', () => {
    const merged = mergePathVariables(
      { KICAD9_3DMODEL_DIR: '/global', bad_name: 'x' },
      { KICAD9_3DMODEL_DIR: '${KIPRJMOD}/models' },
    );
    expect(merged.effective.KICAD9_3DMODEL_DIR).toBe('${KIPRJMOD}/models');
    expect(merged.variables.find((v) => v.scope === 'project')?.shadowsGlobal).toBe(true);
    expect(merged.errors).toHaveLength(1);
  });

  test('embedded inventory + notes extraction', () => {
    const files = [
      { path: 'p/models/chip.step', text: 'STEP' },
      { path: 'p/datasheets/chip.pdf', text: '%PDF' },
      { path: 'p/fonts/Inter.ttf', text: 'font' },
      { path: 'p/README.md', text: '# Sensor\n\nNotes.' },
      { path: 'p/sensor.kicad_sch', text: '(kicad_sch)' },
    ];
    const embedded = embeddedFiles(files);
    expect(embedded.byCategory['model-3d']).toBe(1);
    expect(embedded.byCategory.datasheet).toBe(1);
    expect(embedded.byCategory.font).toBe(1);
    expect(projectNotes(files)?.text).toContain('# Sensor');
  });
});

describe('snapshots, lock, diff, changelog', () => {
  test('snapshot restore plan classifies files', () => {
    const snapshot = makeSnapshot(
      [
        { path: 'a.kicad_sch', text: 'one' },
        { path: 'a.kicad_pcb', text: 'two' },
      ],
      'v1',
      1000,
    );
    const plan = planSnapshotRestore(snapshot, [
      { path: 'a.kicad_sch', text: 'one' },
      { path: 'extra.txt', text: 'x' },
    ]);
    expect(plan.unchanged).toEqual(['a.kicad_sch']);
    expect(plan.added).toEqual(['a.kicad_pcb']);
    expect(plan.removed).toEqual(['extra.txt']);
  });

  test('lock presence: other writer, stale, self', () => {
    const now = 1_000_000;
    const lock = JSON.stringify({ owner: 'user@host', heartbeat: now - 1000 });
    expect(lockPresence('a.kicad_pcb', lock, 'assistant@vm', now).lockedByOther).toBe(true);
    expect(lockPresence('a.kicad_pcb', lock, 'user@host', now).lockedByOther).toBe(false);
    const stale = JSON.stringify({ owner: 'user@host', heartbeat: now - 10 * 60_000 });
    expect(lockPresence('a.kicad_pcb', stale, 'assistant@vm', now).stale).toBe(true);
    expect(lockPresence('a.kicad_pcb', null, 'assistant@vm', now).lockedByOther).toBe(false);
  });

  test('revision diff names semantic changes; git-diffable formats', () => {
    const before = '(kicad_sch (version 20231120) (label "A" (at 0 0 0)))';
    const after = '(kicad_sch (version 20231120) (label "B" (at 0 0 0)))';
    const diff = revisionDiff('a.kicad_sch', before, after);
    expect(diff.gitDiffable).toBe(true);
    expect(diff.identical).toBe(false);
    expect(diff.added.length + diff.changed.length).toBeGreaterThan(0);
    expect(revisionDiff('a.kicad_sch', before, before).identical).toBe(true);
    expect(revisionDiff('render.png', 'x', 'y').gitDiffable).toBe(false);
  });

  test('change log from check runs', () => {
    const log = changeLogFromRuns('sensor', [
      { at: Date.UTC(2026, 0, 2, 10, 0), kind: 'drc', errors: 0, warnings: 2 },
      {
        at: Date.UTC(2026, 0, 1, 9, 0),
        kind: 'erc',
        errors: 1,
        warnings: 0,
        note: 'unconnected pin',
      },
    ]);
    expect(log).toContain('# sensor — change log');
    expect(log.indexOf('ERC')).toBeLessThan(log.indexOf('DRC'));
    expect(log).toContain('unconnected pin');
  });
});
