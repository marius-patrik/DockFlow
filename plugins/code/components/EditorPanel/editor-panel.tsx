import { UntitledCodeEditor } from './untitled-code-editor';

/** Code app panel (`code`; legacy saved layouts restore it as
 * `editor`): untitled Monaco buffer when no file tab is open. */
export function EditorPanel(props: { api?: { id: string } }) {
  return <UntitledCodeEditor panelId={props.api?.id ?? 'code'} />;
}
