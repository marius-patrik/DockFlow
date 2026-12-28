import { describe, expect, test } from 'bun:test';
import { validateConnectionDraft } from '../../src/components/database/validate-connection-draft';
import { validateCreateTableDraft } from '../../src/components/database/validate-create-table-draft';
import { validateRequiredText } from '../../src/lib/form-errors/validate-required-text';
import { validateHostDraft } from '../../src/lib/validate-host-draft';
import { readSourceWithParts } from './read-source-with-parts';

const messages = {
  required: 'required-msg',
  portRange: 'port-msg',
  labels: {
    name: 'Name',
    file: 'File',
    host: 'Host',
    port: 'Port',
    database: 'Database',
    username: 'Username',
    hostname: 'Hostname',
  },
};

describe('validateConnectionDraft', () => {
  test('server engine reports every missing field in order', () => {
    const errors = validateConnectionDraft(
      {
        name: ' ',
        engine: 'postgres',
        host: '',
        port: '0',
        database: '',
        username: '',
        filePath: '',
      },
      messages,
    );
    expect(errors.map((e) => e.fieldId)).toEqual([
      'connection-name',
      'connection-host',
      'connection-port',
      'connection-database',
      'connection-username',
    ]);
    expect(errors[1]?.message).toBe('required-msg');
    expect(errors[2]?.message).toBe('port-msg');
  });

  test('sqlite only needs name and file; valid draft passes', () => {
    expect(
      validateConnectionDraft(
        {
          name: 'Local',
          engine: 'sqlite',
          host: '',
          port: '',
          database: '',
          username: '',
          filePath: '',
        },
        messages,
      ).map((e) => e.fieldId),
    ).toEqual(['connection-file']);
    expect(
      validateConnectionDraft(
        {
          name: 'Prod',
          engine: 'mysql',
          host: 'db',
          port: '3306',
          database: 'app',
          username: 'u',
          filePath: '',
        },
        messages,
      ),
    ).toEqual([]);
  });

  test('non-integer and oversized ports are range errors', () => {
    for (const port of ['abc', '5432.5', '65536', '-1']) {
      const errors = validateConnectionDraft(
        {
          name: 'x',
          engine: 'postgres',
          host: 'h',
          port,
          database: 'd',
          username: 'u',
          filePath: '',
        },
        messages,
      );
      expect(errors).toEqual([{ fieldId: 'connection-port', label: 'Port', message: 'port-msg' }]);
    }
  });
});

describe('validateCreateTableDraft', () => {
  test('table then blank columns in order', () => {
    const errors = validateCreateTableDraft(
      { name: '', columnNames: ['id', ' ', 'email', ''] },
      {
        required: 'required-msg',
        tableNameLabel: 'Table name',
        columnLabel: (index) => `Column ${index + 1} name`,
      },
    );
    expect(errors.map((e) => e.fieldId)).toEqual([
      'create-table-name',
      'create-table-column-1',
      'create-table-column-3',
    ]);
    expect(errors[1]?.label).toBe('Column 2 name');
  });
});

describe('validateHostDraft', () => {
  test('name, hostname, port range', () => {
    expect(
      validateHostDraft({ name: '', hostname: '', port: '99999' }, messages).map((e) => e.fieldId),
    ).toEqual(['host-name', 'host-hostname', 'host-port']);
    expect(validateHostDraft({ name: 'mac', hostname: 'mac.local', port: '22' }, messages)).toEqual(
      [],
    );
  });
});

describe('UX phase 46 form-error adoption wave 4 wiring', () => {
  test('keychain OTP paste URI explains blank and invalid instead of silent no-op', async () => {
    const source = await read('src/components/keychain/item-editor.tsx');
    expect(source).toContain('keychain-otp-paste-uri');
    expect(source).toContain('keychain.otp.invalidUri');
    expect(source).toContain('<FormErrorSummary errors={pasteErrors} />');
    expect(source).not.toContain('disabled={!paste.trim()}');
    const fields = await read('src/components/keychain/fields.tsx');
    expect(fields).toContain('aria-invalid={invalid || undefined}');
    expect(fields).toContain('<RequiredMark />');
  });

  test('document create style labels the name and explains missing capture', async () => {
    const source = await read('src/components/document/DocumentStylesPane.tsx');
    expect(source).toContain('document-new-style-name');
    expect(source).toContain('document.createStyleNoSelection');
    expect(source).toContain('<FormErrorSummary errors={createErrors} />');
    expect(source).not.toContain('disabled={!newName.trim() || !captured}');
  });

  test('document new comment labels the box and explains blank', async () => {
    const source = await read('src/components/document/DocumentSidebar.tsx');
    expect(source).toContain('document-new-comment');
    expect(source).toContain('<FormErrorSummary errors={commentErrors} />');
    expect(source).not.toContain('disabled={!draft.trim()}');
  });
});

const readSource = readSourceWithParts;

describe('validateRequiredText (phase 45)', () => {
  test('blank and whitespace-only report in field order; valid passes', () => {
    const errors = validateRequiredText(
      [
        { fieldId: 'a', label: 'A', value: '  ' },
        { fieldId: 'b', label: 'B', value: 'x' },
        { fieldId: 'c', label: 'C', value: '' },
      ],
      'required-msg',
    );
    expect(errors.map((e) => e.fieldId)).toEqual(['a', 'c']);
    expect(errors[0]).toEqual({ fieldId: 'a', label: 'A', message: 'required-msg' });
    expect(
      validateRequiredText([{ fieldId: 'a', label: 'A', value: ' name ' }], 'required-msg'),
    ).toEqual([]);
  });
});

describe('form-error adoption wave 3 wiring (phase 45)', () => {
  test('rename conversation: labelled, required, summary, no silent disable', () => {
    const source = readSource('src/components/chat/conversation-dialogs.tsx');
    expect(source).toContain('id="conversation-rename-name"');
    expect(source).toContain('<FormErrorSummary');
    expect(source).toContain('<RequiredMark');
    expect(source).toContain('validateRequiredText');
    expect(source).not.toContain('disabled={!renameValue.trim()}');
  });

  test('branch from issue: required marker, summary, pending-only disable', () => {
    const source = readSource('src/components/github/branch-from-issue.tsx');
    expect(source).toContain('id="issue-branch-name"');
    expect(source).toContain('<FormErrorSummary');
    expect(source).toContain('<RequiredMark');
    expect(source).toContain('disabled={createBranch.isPending}');
    expect(source).not.toContain('disabled={!name.trim()');
  });

  test('create PR: visible title/description labels, base error explained', () => {
    const source = readSource('src/components/source-control/GitHubSection.tsx');
    expect(source).toContain('htmlFor="pr-title"');
    expect(source).toContain('htmlFor="pr-body"');
    expect(source).toContain("t('formPrBaseSame')");
    expect(source).toContain('<FormErrorSummary');
    expect(source).not.toContain('disabled={!title.trim()');
    expect(source).not.toContain('aria-label="Pull request title"');
  });
});

describe('UX phase 52 form-error adoption wave 10 wiring', () => {
  test('PCB variant and field forms explain blank and duplicate', () => {
    const source = readSource('src/components/kicad/FieldsPanel.tsx');
    expect(source).toContain('kicad-variant-name-error');
    expect(source).toContain('kicad-field-name-error');
    expect(source).toContain('<FormErrorSummary errors={variantErrors} />');
    expect(source).toContain('<FormErrorSummary errors={fieldErrors} />');
    expect(source).toContain('htmlFor="kicad-variant-name"');
    expect(source).toContain('htmlFor="kicad-field-name"');
    expect(source).not.toContain('disabled={!newVariant.trim()}');
    expect(source).not.toContain('disabled={!newField.trim()}');
  });

  test('3D group JSON import errors land on the field', () => {
    const source = readSource('src/components/blender/NodeGroupProperties.tsx');
    expect(source).toContain('<FormErrorSummary errors={importErrors} />');
    expect(source).toContain('submitImport(mode)');
    expect(source).toContain('focusFormField(importId)');
    expect(source).not.toContain('disabled={!importText.trim()}');
  });
});
describe('UX phase 48 form-error adoption wave 6 wiring', () => {
  const read = async (path: string) => readSourceWithParts(path);

  test('pdf split labels the range and explains blank', async () => {
    const source = await read('src/components/document/PdfTools.tsx');
    expect(source).toContain('pdf-split-range');
    expect(source).toContain('document.splitPages');
    expect(source).toContain('<FormErrorSummary errors={splitErrors} />');
    expect(source).not.toContain('disabled={!bytes || busy || !splitRange.trim()}');
  });
  test('release tag is required-marked and both submits validate it', async () => {
    const source = await read('src/components/github/releases.tsx');
    expect(source).toContain('repository-release-tag');
    expect(source).toContain('<FormErrorSummary errors={formErrors} />');
    expect(source).toContain('requireTag()');
    expect(source).not.toContain('disabled={pending || !tag.trim()}');
    expect(source).not.toContain('disabled={!tag.trim() || generate.isPending}');
  });
  test('cad branch name labels the field and explains blank', async () => {
    const source = await read('src/components/cad/VersionsSection.tsx');
    expect(source).toContain('cad-branch-name');
    expect(source).toContain('<FormErrorSummary errors={branchErrors} />');
    expect(source).not.toContain('disabled={!branchName.trim() || branch.isPending}');
  });
});
describe('UX phase 50 form-error adoption wave 8 wiring', () => {
  const read = async (path: string) => readSourceWithParts(path);

  test('git new branch explains blank on Enter and click alike', async () => {
    const source = await read('src/panels/GitPanel.tsx');
    expect(source).toContain('git-new-branch-error');
    expect(source).toContain("if (event.key === 'Enter') submitNewBranch();");
    expect(source).not.toContain('disabled={!newBranch.trim()');
  });
  test('database rename table has a visible label and explains blank', async () => {
    const source = await read('src/panels/DatabasePanel.tsx');
    expect(source).toContain('database-rename-table-error');
    expect(source).toContain('<FormErrorSummary errors={renameErrors} />');
    expect(source).not.toContain('disabled={!renameValue.trim()');
  });
  test('video new playlist labels the name and explains blank', async () => {
    const source = await read('src/components/video/VideoLibrarySidebar.tsx');
    expect(source).toContain('video-playlist-name-error');
    expect(source).toContain('<FormErrorSummary errors={playlistErrors} />');
    expect(source).not.toContain('disabled={!playlistName.trim()}');
  });
});
describe('UX phase 49 form-error adoption wave 7 wiring', () => {
  const read = async (path: string) => readSourceWithParts(path);

  test('brush asset save labels the name and explains blank', async () => {
    const source = await read('src/components/blender/BrushAssetShelf.tsx');
    expect(source).toContain('blender-brush-asset-name');
    expect(source).toContain('<FormErrorSummary errors={errors} />');
    expect(source).toContain('<RequiredMark />');
    expect(source).not.toContain('disabled={!name.trim()}');
  });
  test('point-cloud attribute explains blank and duplicate names', async () => {
    const source = await read('src/components/blender/PointCloudProperties.tsx');
    expect(source).toContain('attributeErrors');
    expect(source).toContain('already exists');
    expect(source).toContain('<FormErrorSummary errors={attributeErrors} />');
    expect(source).not.toContain('disabled={!attributeName.trim()}');
  });
  test('CAD add-in manifest labels the field and surfaces parse errors on it', async () => {
    const source = await read('src/components/cad/CustomisationSection.tsx');
    expect(source).toContain('cad-addin-manifest');
    expect(source).toContain('manifestServerError');
    expect(source).toContain('<FormErrorSummary errors={manifestErrors} />');
    expect(source).not.toContain('disabled={!manifest.trim()}');
  });
});
describe('UX phase 47 form-error adoption wave 5 wiring', () => {
  const read = async (path: string) => readSourceWithParts(path);

  test('database add/rename column explain blank names', async () => {
    const source = await read('src/components/database/structure-tab.tsx');
    expect(source).toContain('database-add-column-name');
    expect(source).toContain('database-rename-column-name');
    expect(source).toContain('<FormErrorSummary errors={addErrors} />');
    expect(source).toContain('<FormErrorSummary errors={renameErrors} />');
    expect(source).not.toContain('disabled={!newColumn.name.trim()');
    expect(source).not.toContain('disabled={!renameValue.trim()');
  });
  test('music smart playlist labels the name and explains blank', async () => {
    const source = await read('src/components/music/music-smart-playlist.tsx');
    expect(source).toContain('music-smart-playlist-name');
    expect(source).toContain('<FormErrorSummary errors={nameErrors} />');
    expect(source).toContain('<RequiredMark />');
    expect(source).not.toContain('disabled={!name.trim()}');
  });
});
describe('UX phase 51 form-error adoption wave 9 wiring', () => {
  test('untitled save-as explains blank on Enter and click alike', () => {
    const source = readSource('src/panels/EditorPanel.tsx');
    expect(source).toContain('untitled-path-error');
    expect(source).toContain('<FormErrorSummary errors={saveAsErrors} />');
    expect(source).toContain("if (event.key === 'Enter') submitSaveAs();");
    expect(source).not.toContain('disabled={!saveAsPath.trim()');
  });
  test('diagram rename explains blank without clicking a disabled button', () => {
    const source = readSource('src/panels/FlowPanel.tsx');
    expect(source).toContain('diagram-name-error');
    expect(source).not.toContain("getElementById('diagram-rename-save')?.click()");
  });
  test('image preset group labels the name and explains blank', () => {
    const source = readSource('src/components/image/PresetsSection.tsx');
    expect(source).toContain('image-preset-group-name-error');
    expect(source).toContain('<FormErrorSummary errors={groupErrors} />');
    expect(source).toContain('htmlFor="image-preset-group-name"');
    expect(source).not.toContain('disabled={!groupName.trim()}');
  });
});
describe('UX phase 53 form-error adoption wave 11 wiring', () => {
  test('GitHub team dialog explains blank name, Enter submits', () => {
    const source = readSource('src/components/github/orgs.tsx');
    expect(source).toContain('htmlFor="github-team-name"');
    expect(source).toContain('github-team-name-error');
    expect(source).toContain('<FormErrorSummary errors={errors} />');
    expect(source).toContain("focusFormField('github-team-name')");
    expect(source).not.toContain('disabled={!name.trim() || pending}');
  });
  test('Actions secret/variable forms explain blank fields', () => {
    const source = readSource('src/components/github/settings-actions.tsx');
    expect(source).toContain('htmlFor="github-secret-name"');
    expect(source).toContain('htmlFor="github-secret-value"');
    expect(source).toContain('htmlFor="github-variable-name"');
    expect(source).toContain('<FormErrorSummary errors={secretErrors} />');
    expect(source).toContain('<FormErrorSummary errors={variableErrors} />');
    expect(source).not.toContain('disabled={!secretName.trim()');
    expect(source).not.toContain('disabled={!variableName.trim()');
  });
});
const read = async (path: string) => readSourceWithParts(path);
describe('UX phase 56 form-error adoption wave 14 wiring', () => {
  test('CAD viewport named view, selection set and rename explain blank and missing selection', () => {
    const source = readSource('src/components/cad/ViewportSection.tsx');
    expect(source).toContain('htmlFor="cad-viewport-view-name"');
    expect(source).toContain('htmlFor="cad-viewport-set-name"');
    expect(source).toContain('htmlFor="cad-viewport-rename-node"');
    expect(source).toContain('<FormErrorSummary errors={viewErrors} />');
    expect(source).toContain('<FormErrorSummary errors={setErrors} />');
    expect(source).toContain('<FormErrorSummary errors={renameErrors} />');
    expect(source).toContain("t('cadViewport.selectFeatureFirst')");
    expect(source).toContain("focusFormField('cad-viewport-view-name')");
    expect(source).not.toContain('disabled={!viewName.trim()}');
    expect(source).not.toContain('disabled={!setName.trim()');
    expect(source).not.toContain('disabled={!renameDraft.trim()');
  });
});

describe('UX phase 54 form-error adoption wave 12 wiring', () => {
  test('thread new label/milestone explain blank, Enter submits', () => {
    const source = readSource('src/components/github/thread-meta/part-01.tsx');
    expect(source).toContain('htmlFor="github-new-label-name"');
    expect(source).toContain('htmlFor="github-new-milestone-title"');
    expect(source).toContain('<FormErrorSummary errors={labelErrors} />');
    expect(source).toContain('<FormErrorSummary errors={milestoneErrors} />');
    expect(source).toContain("focusFormField('github-new-label-name')");
    expect(source).toContain("focusFormField('github-new-milestone-title')");
    expect(source).not.toContain('disabled={!newLabel.trim()');
    expect(source).not.toContain('disabled={!newMilestone.trim()');
  });
  test('sheet custom theme name explains blank, Enter submits', () => {
    const source = readSource('src/components/sheet/sheet-themes-section.tsx');
    expect(source).toContain('htmlFor="sheet-custom-theme-name"');
    expect(source).toContain('<FormErrorSummary errors={customErrors} />');
    expect(source).toContain("focusFormField('sheet-custom-theme-name')");
    expect(source).not.toContain('disabled={!customName.trim()}');
  });
  test('music artwork URL and genre rename explain blank fields', () => {
    const source = readSource('src/components/music/music-metadata-view.tsx');
    expect(source).toContain('htmlFor="music-artwork-url"');
    expect(source).toContain('htmlFor="music-genre-from"');
    expect(source).toContain('htmlFor="music-genre-to"');
    expect(source).toContain('<FormErrorSummary errors={artworkErrors} />');
    expect(source).toContain('<FormErrorSummary errors={genreErrors} />');
    expect(source).not.toContain('disabled={!artworkUrl.trim()');
    expect(source).not.toContain('disabled={!genreFrom.trim()');
  });
});

describe('UX phase 55 form-error adoption wave 13 wiring', () => {
  test('document open path/URL explain blank, Enter submits', () => {
    const source = readSource('src/panels/DocumentEmptyState.tsx');
    expect(source).toContain('htmlFor="document-open-path"');
    expect(source).toContain('htmlFor="document-open-url"');
    expect(source).toContain('<FormErrorSummary errors={pathErrors} />');
    expect(source).toContain('<FormErrorSummary errors={urlErrors} />');
    expect(source).toContain("focusFormField('document-open-path')");
    expect(source).toContain("focusFormField('document-open-url')");
    expect(source).not.toContain('disabled={!path.trim()}');
    expect(source).not.toContain('disabled={!url.trim()}');
  });
  test('document style-set name explains blank, Enter submits', () => {
    const source = readSource('src/components/document/DocumentStylesPane.tsx');
    expect(source).toContain('htmlFor="document-new-style-set-name"');
    expect(source).toContain('<FormErrorSummary errors={setErrors} />');
    expect(source).toContain("focusFormField('document-new-style-set-name')");
    expect(source).not.toContain('disabled={!newSetName.trim()}');
  });
});
