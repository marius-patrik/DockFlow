/** Screen-reader announcement text (selection/tool/colour/transform). */
export function announcementText(
  event:
    | { type: 'selection'; name: string; kind: string }
    | { type: 'tool'; label: string }
    | { type: 'colour'; label: string; value: string }
    | { type: 'transform'; name: string; x: number; y: number; width: number; height: number }
    | { type: 'artboard'; name: string },
): string {
  switch (event.type) {
    case 'selection':
      return `${event.name}, ${event.kind}, selected`;
    case 'tool':
      return `${event.label} tool`;
    case 'colour':
      return `${event.label} ${event.value}`;
    case 'transform':
      return `${event.name} at ${Math.round(event.x)}, ${Math.round(event.y)}, ${Math.round(event.width)} by ${Math.round(event.height)} points`;
    case 'artboard':
      return `Artboard ${event.name}`;
  }
}
