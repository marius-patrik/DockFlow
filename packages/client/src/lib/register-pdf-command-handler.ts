import { commandHandlers, type PdfCommandAction } from '@dockflow/plugin-document/functions/pdf';

/** Each PdfPanel instance registers its handler under its Dockview panel id;
 * the single global keybinding dispatches to the *active* panel only. */
export function registerPdfCommandHandler(
  panelId: string,
  handler: (action: PdfCommandAction) => void,
): () => void {
  commandHandlers.set(panelId, handler);
  return () => {
    if (commandHandlers.get(panelId) === handler) commandHandlers.delete(panelId);
  };
}
