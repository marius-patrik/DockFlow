import { GlobalToolbar } from '@/components/global-toolbar';
import type { ShellElementProps } from './part-01';

/** The global toolbar element: one toolbar for every tab, driven by the
 * focused target + active panel (.agents/requirements/global-toolbar.md). */
export function ToolbarActionsElement({ region }: ShellElementProps) {
  return <GlobalToolbar region={region} />;
}
