export function floatingElements(): HTMLElement[] {
  return [
    ...document.querySelectorAll<HTMLElement>('.dv-floating-overlay-host .dv-resize-container'),
  ];
}
