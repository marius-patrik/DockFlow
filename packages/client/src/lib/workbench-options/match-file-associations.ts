import { EDITOR_LANGUAGES } from '@/lib/editor-status';

/**
 * `files.associations` glob -> language mapping for the editor
 * (.agents/notes/plans/vscode-settings-batch2.md). VS Code uses an object;
 * Dockflow settings are scalar, so the text form is
 * `*.foo: json; **\/Dockerfile.*: dockerfile` and a JSON object string
 * is accepted verbatim. Later entries win. Junk is dropped.
 */
export interface FileAssociation {
  pattern: string;
  language: string;
}

export const KNOWN_LANGUAGES: ReadonlySet<string> = new Set(EDITOR_LANGUAGES);
