import { describe, expect, test } from 'bun:test';
import { validateConnectionDraft } from '../../src/components/database/validate-connection-draft';
import { validateCreateTableDraft } from '../../src/components/database/validate-create-table-draft';
import { validateHostDraft } from '../../src/lib/validate-host-draft';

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
  const read = (path: string) => Bun.file(new URL(`../../${path}`, import.meta.url)).text();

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

describe('UX phase 50 form-error adoption wave 8 wiring', () => {
  const read = (path: string) => Bun.file(new URL(`../../${path}`, import.meta.url)).text();

  test('git new branch explains blank on Enter and click alike', async () => {
    const source = await read('src/panels/GitPanel.tsx');
    expect(source).toContain('git-new-branch-error');
    expect(source).toContain('<FormErrorSummary errors={branchErrors} />');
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
