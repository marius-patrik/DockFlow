import { documentPanelId } from '@dockflow/plugin-document/functions/document';
import { DocumentWorkspace } from './DocumentPanel-document-workspace';

/** Per-file Document panel (`document:<path>`, legacy `pdf:<path>`). */
export function DocumentFilePanel(props: { params: { path: string }; api?: { id: string } }) {
  const path = props.params.path;
  return (
    <DocumentWorkspace
      key={`path:${path}`}
      // Legacy pdf:<path> tabs keep their id; contributions register
      // under the real Dockview id so toolbar/omnibar still match.
      panelId={props.api?.id ?? documentPanelId(path)}
      source={{ kind: 'path', path }}
    />
  );
}
