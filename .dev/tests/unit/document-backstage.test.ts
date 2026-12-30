import { describe, expect, test } from 'bun:test';
import { addDocumentVersion } from '../../../packages/client/src/lib/document/add-document-version';
import {
  BACKSTAGE_TEMPLATES,
  DEFAULT_PDF_EXPORT,
} from '../../../packages/client/src/lib/document/backstage';
import { canEditInMode } from '../../../packages/client/src/lib/document/can-edit-in-mode';
import { closeDecision } from '../../../packages/client/src/lib/document/close-decision';
import { compareVersions } from '../../../packages/client/src/lib/document/compare-versions';
import { documentStatistics } from '../../../packages/client/src/lib/document/document-statistics';
import { editingAllowed } from '../../../packages/client/src/lib/document/editing-allowed';
import { emptyDocumentProperties } from '../../../packages/client/src/lib/document/empty-document-properties';
import { inspectDocument } from '../../../packages/client/src/lib/document/inspect-document';
import { isUserTemplateFile } from '../../../packages/client/src/lib/document/is-user-template-file';
import { normalizeDocumentProperties } from '../../../packages/client/src/lib/document/normalize-document-properties';
import { normalizeRecentDocuments } from '../../../packages/client/src/lib/document/normalize-recent-documents';
import { normalizeRecoverySnapshots } from '../../../packages/client/src/lib/document/normalize-recovery-snapshots';
import { normalizeTemplatePreviewSize } from '../../../packages/client/src/lib/document/normalize-template-preview-size';
import { normalizeTextEncoding } from '../../../packages/client/src/lib/document/normalize-text-encoding';
import { pruneRecoverySnapshots } from '../../../packages/client/src/lib/document/prune-recovery-snapshots';
import { pushRecentDocument } from '../../../packages/client/src/lib/document/push-recent-document';
import { recoveryNeeded } from '../../../packages/client/src/lib/document/recovery-needed';
import { registerUserTemplate } from '../../../packages/client/src/lib/document/register-user-template';
import { removePersonalInformation } from '../../../packages/client/src/lib/document/remove-personal-information';
import { removeRecentDocument } from '../../../packages/client/src/lib/document/remove-recent-document';
import { searchCommands } from '../../../packages/client/src/lib/document/search-commands';
import { searchTemplates } from '../../../packages/client/src/lib/document/search-templates';
import { templateCategories } from '../../../packages/client/src/lib/document/template-categories';
import { templatePreviewLines } from '../../../packages/client/src/lib/document/template-preview-lines';
import { templateStarterContent } from '../../../packages/client/src/lib/document/template-starter-content';
import { toggleMarkFinal } from '../../../packages/client/src/lib/document/toggle-mark-final';
import { togglePinRecent } from '../../../packages/client/src/lib/document/toggle-pin-recent';
import { upsertCustomProperty } from '../../../packages/client/src/lib/document/upsert-custom-property';
import { upsertRecoverySnapshot } from '../../../packages/client/src/lib/document/upsert-recovery-snapshot';
import { validateCustomProperty } from '../../../packages/client/src/lib/document/validate-custom-property';
import { validatePdfExportOptions } from '../../../packages/client/src/lib/document/validate-pdf-export-options';
import { versionById } from '../../../packages/client/src/lib/document/version-by-id';

describe('backstage §1 recent documents', () => {
  test('pinned first, then most recent; push dedupes and caps', () => {
    let list = pushRecentDocument([], { id: 'a', title: 'A', path: '', openedAt: 1 });
    list = pushRecentDocument(list, { id: 'b', title: 'B', path: '', openedAt: 2 });
    list = togglePinRecent(list, 'a');
    expect(list.map((item) => item.id)).toEqual(['a', 'b']);
    list = pushRecentDocument(list, { id: 'a', title: 'A2', path: '', openedAt: 3 });
    expect(list).toHaveLength(2);
    expect(list[0]?.pinned).toBe(true);
    expect(list[0]?.title).toBe('A2');
    expect(removeRecentDocument(list, 'a').map((item) => item.id)).toEqual(['b']);
  });
  test('normalize drops junk and duplicates', () => {
    const list = normalizeRecentDocuments([
      { id: 'a', title: 'A', openedAt: 5 },
      { id: 'a', title: 'dup' },
      { title: 'no id' },
      'junk',
      null,
    ]);
    expect(list).toHaveLength(1);
    expect(normalizeRecentDocuments('nope')).toEqual([]);
  });
});

describe('backstage §1 open modes and mark as final', () => {
  test('read-only and protected block edits, copy edits', () => {
    expect(canEditInMode('edit')).toBe(true);
    expect(canEditInMode('copy')).toBe(true);
    expect(canEditInMode('read-only')).toBe(false);
    expect(canEditInMode('protected')).toBe(false);
  });
  test('mark as final blocks editing until undone', () => {
    const marked = toggleMarkFinal({ final: false, markedAt: null }, 100);
    expect(marked).toEqual({ final: true, markedAt: 100 });
    expect(editingAllowed('edit', marked)).toBe(false);
    expect(editingAllowed('edit', toggleMarkFinal(marked, 200))).toBe(true);
  });
  test('close prompts only when dirty', () => {
    expect(closeDecision(true)).toBe('prompt');
    expect(closeDecision(false)).toBe('close');
  });
});

describe('backstage §1 properties', () => {
  test('normalize keeps known string fields only', () => {
    const props = normalizeDocumentProperties({ title: 'T', author: 3, bogus: 'x' });
    expect(props.title).toBe('T');
    expect(props.author).toBe('');
  });
  test('custom properties validate by type and upsert by name', () => {
    expect(validateCustomProperty({ name: '', type: 'text', value: '' })).toBe('name-required');
    expect(validateCustomProperty({ name: 'N', type: 'number', value: 'x' })).toBe('not-a-number');
    expect(validateCustomProperty({ name: 'D', type: 'date', value: 'nope' })).toBe('not-a-date');
    expect(validateCustomProperty({ name: 'Y', type: 'yes-no', value: 'maybe' })).toBe(
      'not-yes-no',
    );
    expect(validateCustomProperty({ name: 'Y', type: 'yes-no', value: 'yes' })).toBeNull();
    const list = upsertCustomProperty([], { name: 'Client', type: 'text', value: 'A' });
    const next = upsertCustomProperty(list, { name: 'client', type: 'text', value: 'B' });
    expect(next).toHaveLength(1);
    expect(next[0]?.value).toBe('B');
  });
  test('remove personal information strips author/manager/company only', () => {
    const props = {
      ...emptyDocumentProperties(),
      title: 'Keep',
      author: 'Alex',
      manager: 'Boss',
      company: 'ACME',
    };
    const result = removePersonalInformation(props, [
      { name: 'Owner', type: 'text', value: 'me' },
      { name: 'Client', type: 'text', value: 'them' },
    ]);
    expect(result.properties.title).toBe('Keep');
    expect(result.properties.author).toBe('');
    expect(result.custom.map((prop) => prop.name)).toEqual(['Client']);
    expect(result.removed).toEqual(['author', 'manager', 'company', 'Owner']);
  });
  test('statistics count words, chars, lines, paragraphs, pages', () => {
    const stats = documentStatistics('one two\nthree\n\nfour', 2);
    expect(stats.words).toBe(4);
    expect(stats.lines).toBe(4);
    expect(stats.paragraphs).toBe(3);
    expect(stats.pages).toBe(2);
    expect(documentStatistics('').pages).toBe(1);
  });
});

describe('backstage §1 inspect document', () => {
  test('finds comments, revisions, hidden text, custom XML, personal info', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'comment', content: [] },
        { type: 'revision', content: [] },
        { type: 'paragraph', attrs: { hidden: true }, content: [] },
        { type: 'customXml', content: [] },
      ],
    };
    const findings = inspectDocument(
      doc,
      { ...emptyDocumentProperties(), author: 'Alex' },
      [],
      'Header text',
    );
    const byKind = Object.fromEntries(findings.map((f) => [f.kind, f.count]));
    expect(byKind).toEqual({
      comments: 1,
      revisions: 1,
      'hidden-text': 1,
      'headers-footers': 1,
      'custom-xml': 1,
      'personal-info': 1,
    });
    expect(inspectDocument({ type: 'doc', content: [] }, emptyDocumentProperties(), [])).toEqual(
      [],
    );
  });
});

describe('backstage §1 autorecover and versions', () => {
  test('recovery needed only when snapshot newer than save', () => {
    const snap = { id: 'c', title: 'T', savedAt: 200, content: '<p>x</p>' };
    expect(recoveryNeeded(snap, 100)).toBe(true);
    expect(recoveryNeeded(snap, 300)).toBe(false);
    const list = upsertRecoverySnapshot([], snap);
    expect(normalizeRecoverySnapshots(list)).toEqual(list);
    expect(pruneRecoverySnapshots(list, 200 + 1000, 500)).toEqual([]);
  });
  test('versions list, preview lookup and compare', () => {
    let versions = addDocumentVersion([], {
      id: 'v1',
      label: 'one',
      createdAt: 1,
      content: '<p>alpha</p><p>beta</p>',
    });
    versions = addDocumentVersion(versions, {
      id: 'v2',
      label: 'two',
      createdAt: 2,
      content: '<p>alpha</p><p>gamma delta</p>',
    });
    expect(versions.map((v) => v.id)).toEqual(['v2', 'v1']);
    expect(versionById(versions, 'v1')?.wordCount).toBe(2);
    const older = versionById(versions, 'v1');
    const newer = versionById(versions, 'v2');
    if (!older || !newer) throw new Error('versions missing');
    expect(compareVersions(older, newer)).toEqual({
      wordsDelta: 1,
      addedLines: 1,
      removedLines: 1,
    });
  });
});

describe('backstage §1 templates, pdf options, tell me', () => {
  test('user templates are .dotx/.dotm, search and categories work', () => {
    expect(isUserTemplateFile('memo.dotx')).toBe(true);
    expect(isUserTemplateFile('memo.docx')).toBe(false);
    const list = registerUserTemplate(BACKSTAGE_TEMPLATES, 'My Memo.dotm');
    expect(searchTemplates(list, 'memo').map((item) => item.id)).toContain('custom:my memo');
    expect(registerUserTemplate(list, 'My Memo.dotm')).toHaveLength(list.length);
    expect(searchTemplates(list, '', 'Business').length).toBeGreaterThan(0);
    expect(templateCategories(list)).toContain('Custom');
  });
  test('pdf export options validate page ranges', () => {
    expect(validatePdfExportOptions(DEFAULT_PDF_EXPORT, 3)).toEqual([]);
    expect(
      validatePdfExportOptions({ ...DEFAULT_PDF_EXPORT, range: 'pages', pages: '' }, 3),
    ).toEqual(['pages-required']);
    expect(
      validatePdfExportOptions({ ...DEFAULT_PDF_EXPORT, range: 'pages', pages: '1-9' }, 3),
    ).toEqual(['pages-out-of-range']);
    expect(
      validatePdfExportOptions({ ...DEFAULT_PDF_EXPORT, range: 'pages', pages: '1-2, 3' }, 3),
    ).toEqual([]);
  });
  test('tell me ranks label hits before keyword hits', () => {
    const commands = [
      { id: 'a', label: 'Print', keywords: 'pdf' },
      { id: 'b', label: 'Export', keywords: 'print pdf' },
    ];
    expect(searchCommands(commands, 'print').map((cmd) => cmd.id)).toEqual(['a', 'b']);
    expect(searchCommands(commands, '')).toHaveLength(2);
  });
  test('encoding normalizes to utf-8 fallback', () => {
    expect(normalizeTextEncoding('windows-1250')).toBe('windows-1250');
    expect(normalizeTextEncoding('bogus')).toBe('utf-8');
  });
});

describe('backstage §1 template preview thumbnails', () => {
  test('every built-in has starter content; custom/unknown have none', () => {
    for (const template of BACKSTAGE_TEMPLATES) {
      expect(templateStarterContent(template)).not.toBeNull();
    }
    const custom = registerUserTemplate(BACKSTAGE_TEMPLATES, 'Mine.dotx').at(-1);
    if (!custom) throw new Error('custom template missing');
    expect(templateStarterContent(custom)).toBeNull();
    expect(
      templateStarterContent({ id: 'nope', title: 'Nope', category: 'X', custom: false }),
    ).toBeNull();
  });
  test('preview lines are the starter first lines, capped; blank is empty page', () => {
    const letter = BACKSTAGE_TEMPLATES.find((item) => item.id === 'letter');
    const blank = BACKSTAGE_TEMPLATES.find((item) => item.id === 'blank');
    if (!letter || !blank) throw new Error('templates missing');
    expect(templatePreviewLines(letter, 3)).toEqual([
      'Your name',
      'Your address',
      'Recipient name',
    ]);
    expect(templatePreviewLines(letter)).toHaveLength(6);
    expect(templatePreviewLines(blank)).toEqual([]);
  });
  test('custom preview falls back to title + category; size normalizes', () => {
    const custom = registerUserTemplate(BACKSTAGE_TEMPLATES, 'Mine.dotm').at(-1);
    if (!custom) throw new Error('custom template missing');
    expect(templatePreviewLines(custom)).toEqual(['Mine', 'Custom']);
    expect(normalizeTemplatePreviewSize('large')).toBe('large');
    expect(normalizeTemplatePreviewSize('huge')).toBe('medium');
    expect(normalizeTemplatePreviewSize(undefined)).toBe('medium');
  });
});
