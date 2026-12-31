export function openPalette() {
  window.dispatchEvent(new CustomEvent('dockflow:open-palette'));
}
