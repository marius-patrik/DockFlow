import type { CadCamTool } from '../../cad-types';
import { csvCell } from './csv-cell';

/** CAM tool list CSV for the tools a setup actually uses. */
export function camToolListCsv(tools: CadCamTool[]): string {
  const lines = [
    'tool_number,name,kind,diameter_mm,corner_radius_mm,flutes,flute_length_mm,overall_length_mm,material,holder_diameter_mm,stick_out_mm',
    ...tools.map((tool) =>
      [
        tool.toolNumber,
        tool.name,
        tool.kind,
        tool.diameterMm,
        tool.cornerRadiusMm ?? '',
        tool.flutes,
        tool.fluteLengthMm,
        tool.overallLengthMm,
        tool.material,
        tool.holderDiameterMm,
        tool.stickOutMm,
      ]
        .map(csvCell)
        .join(','),
    ),
  ];
  return `${lines.join('\n')}\n`;
}
