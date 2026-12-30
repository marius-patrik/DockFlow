import type { BrowserPanelProps } from '@dockflow/plugin-browser/components/browser/browser-panel-props';
import { BrowserPanel } from './browser-panel';

/** Per-page browser panel (id browser:<id>, params from Dockview). */
export function BrowserPagePanel(props: BrowserPanelProps) {
  return <BrowserPanel {...props} />;
}
