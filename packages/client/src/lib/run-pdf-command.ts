import { commandHandlers, type PdfCommandAction } from '@dockflow/plugin-document/functions/pdf';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';

export function runPdfCommand(action: PdfCommandAction): boolean {
  const active = getShellHost().activePanelId();
  if (!active) return false;
  const handler = commandHandlers.get(active);
  if (!handler) return false;
  handler(action);
  return true;
}
