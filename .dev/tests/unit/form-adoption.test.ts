import { describe, expect, test } from 'bun:test';
import { validateConnectionDraft } from '../../../packages/client/src/components/database/validate-connection-draft';
import { validateCreateTableDraft } from '../../../packages/client/src/components/database/validate-create-table-draft';
import { validateRequiredText } from '../../../packages/client/src/lib/form-errors/validate-required-text';
import { validateHostDraft } from '../../../packages/client/src/lib/validate-host-draft';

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

  test('remote form prefix and keychain credential requirement (TODO row 53)', () => {
    const remote = {
      ...messages,
      labels: { ...messages.labels, credentialItem: 'Keychain item' },
    };
    expect(
      validateHostDraft(
        {
          name: 'mac',
          hostname: 'mac.local',
          port: 'abc',
          prefix: 'remote-host',
          authMethod: 'keychain-key',
          credentialItemId: '',
        },
        remote,
      ).map((e) => e.fieldId),
    ).toEqual(['remote-host-port', 'remote-host-credential']);
    expect(
      validateHostDraft(
        {
          name: 'mac',
          hostname: 'mac.local',
          port: '22',
          prefix: 'remote-host',
          authMethod: 'keychain-password',
          credentialItemId: 'item-1',
        },
        remote,
      ),
    ).toEqual([]);
    expect(
      validateHostDraft(
        { name: 'mac', hostname: 'mac.local', port: '22', authMethod: 'agent' },
        remote,
      ),
    ).toEqual([]);
  });
});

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
