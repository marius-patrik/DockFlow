/** The command VS Code registers to focus a contributed container. */
export function viewsContainerFocusCommand(id: string): string {
  return `workbench.view.extension.${id}`;
}
