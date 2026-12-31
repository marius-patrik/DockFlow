import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import type { FormFieldError } from '@dockflow/lib/form-errors/form-error-types';
import type { Engine } from './database-types';

/** Localised messages + labels the connection validator reports with. */
export interface ConnectionDraftMessages {
  required: string;
  portRange: string;
  labels: {
    name: string;
    file: string;
    host: string;
    port: string;
    database: string;
    username: string;
  };
}

/**
 * Connection-dialog validation (UX phase 31): name always; SQLite
 * needs its file, server engines need host, a valid port, database
 * and username. Password stays optional — blank keeps the current
 * one on edit and passwordless local servers exist.
 */
export function validateConnectionDraft(
  draft: {
    name: string;
    engine: Engine;
    host: string;
    port: string;
    database: string;
    username: string;
    filePath: string;
  },
  messages: ConnectionDraftMessages,
): FormFieldError[] {
  const port = Number(draft.port);
  const portValid = Number.isInteger(port) && port >= 1 && port <= 65535;
  return collectFormErrors([
    {
      fieldId: 'connection-name',
      label: messages.labels.name,
      message: draft.name.trim() ? null : messages.required,
    },
    ...(draft.engine === 'sqlite'
      ? [
          {
            fieldId: 'connection-file',
            label: messages.labels.file,
            message: draft.filePath.trim() ? null : messages.required,
          },
        ]
      : [
          {
            fieldId: 'connection-host',
            label: messages.labels.host,
            message: draft.host.trim() ? null : messages.required,
          },
          {
            fieldId: 'connection-port',
            label: messages.labels.port,
            message: portValid ? null : messages.portRange,
          },
          {
            fieldId: 'connection-database',
            label: messages.labels.database,
            message: draft.database.trim() ? null : messages.required,
          },
          {
            fieldId: 'connection-username',
            label: messages.labels.username,
            message: draft.username.trim() ? null : messages.required,
          },
        ]),
  ]);
}
