/** Command ids offered for each right-click target type, in order. */
export function contextCommandIdsFor(target: string): string[] {
  switch (target) {
    case 'kicad-symbol':
      return [
        'kicad.schematic.editValue',
        'kicad.schematic.rotate',
        'kicad.schematic.mirrorX',
        'kicad.schematic.mirrorY',
        'kicad.schematic.duplicate',
        'kicad.schematic.copy',
        'kicad.schematic.cut',
        'kicad.schematic.delete',
      ];
    case 'kicad-wire':
    case 'kicad-label':
      return ['kicad.schematic.copy', 'kicad.schematic.cut', 'kicad.schematic.delete'];
    case 'kicad-footprint':
      return ['kicad.pcb.rotate', 'kicad.pcb.flip', 'kicad.pcb.delete'];
    case 'kicad-pad':
    case 'kicad-net':
      return ['kicad.pcb.route', 'kicad.pcb.via'];
    case 'kicad-track':
    case 'kicad-via':
    case 'kicad-zone':
      return ['kicad.pcb.delete', 'kicad.pcb.fillZones'];
    case 'kicad-sheet':
      return ['kicad.editor.schematic', 'kicad.annotate'];
    case 'kicad-canvas':
      return [
        'kicad.schematic.paste',
        'kicad.schematic.addSymbol',
        'kicad.schematic.wire',
        'kicad.schematic.label',
        'kicad.schematic.zoomFit',
        'kicad.editor.preferences',
      ];
    case 'kicad-board-canvas':
      return [
        'kicad.pcb.route',
        'kicad.pcb.via',
        'kicad.pcb.zone',
        'kicad.pcb.fillZones',
        'kicad.editor.preferences',
      ];
    default:
      return [];
  }
}
