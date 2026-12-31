import type { ErcMarker, ErcSettings } from './schematic';

export function excludeMarker(
  settings: ErcSettings,
  marker: ErcMarker,
  comment: string,
): ErcSettings {
  return {
    ...settings,
    exclusions: [
      ...settings.exclusions,
      {
        rule: marker.rule,
        ...(marker.reference ? { reference: marker.reference } : {}),
        message: marker.message,
        ...(marker.sheetPath ? { sheetPath: marker.sheetPath } : {}),
        comment: comment.slice(0, 500),
      },
    ],
  };
}
