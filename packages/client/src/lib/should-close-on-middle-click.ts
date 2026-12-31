/** Middle-click closes a tab (VS Code behaviour); pinned tabs are
 * spared, matching Close others / Close to the right. */
export function shouldCloseOnMiddleClick(button: number, pinned: boolean): boolean {
  return button === 1 && !pinned;
}
