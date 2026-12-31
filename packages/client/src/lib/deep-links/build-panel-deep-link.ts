import { buildHttpsDockflowLink } from './build-https-dockflow-link';
import { isLinkablePanelId } from './is-linkable-panel-id';

/**
 * Copy-link affordance target (PLAN row 26, plan custom-links.md
 * slice 2): the shareable HTTPS spelling of `ui.openPanel` for a
 * registered panel, bound to the caller's current host origin —
 * never a hardcoded host, so the copied link resolves on whatever
 * host serves the client. Only registered panel ids are linkable:
 * editor tabs (`editor:<path>`), unknown ids and empty ids return
 * null so callers offer no copy action instead of minting a link
 * the executor would open as a bogus panel.
 */
export function buildPanelDeepLink(panelId: string, origin: string): string | null {
  if (!isLinkablePanelId(panelId)) return null;
  return buildHttpsDockflowLink(origin, 'ui.openPanel', { panelId });
}
