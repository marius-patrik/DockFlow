import { useAppStore } from '@/store/app-store';
import { commandHandlers, type PdfCommandAction } from '@dockflow/plugin-document/functions/pdf';

export function runPdfCommand(action: PdfCommandAction): boolean {
  const active = useAppStore.getState().activePanelId;
  if (!active) return false;
  const handler = commandHandlers.get(active);
  if (!handler) return false;
  handler(action);
  return true;
}
