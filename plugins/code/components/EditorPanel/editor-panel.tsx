import { UntitledCodeEditor } from './untitled-code-editor';

/** Code panel: untitled buffer when no file tab is open. Legacy
 * `editor` panel id; the Document app hosts the same surface. */
export function EditorPanel() {
  return <UntitledCodeEditor panelId="editor" />;
}
