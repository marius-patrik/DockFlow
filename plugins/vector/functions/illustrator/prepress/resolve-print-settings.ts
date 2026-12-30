import { defaultScreening } from './default-screening';
import type { PrintSettings, ResolvedPrintSettings } from './prepress-types';

/** Fill slice-35 defaults over any (possibly legacy) print settings. */
export function resolvePrintSettings(settings: PrintSettings): ResolvedPrintSettings {
  return {
    ...settings,
    placement: settings.placement ?? 'center',
    placementOffsetX: settings.placementOffsetX ?? 0,
    placementOffsetY: settings.placementOffsetY ?? 0,
    tileMode: settings.tileMode ?? 'full',
    imageableMargin: settings.imageableMargin ?? 36,
    overprintBlack: settings.overprintBlack ?? false,
    screening: { ...defaultScreening(), ...settings.screening },
    emulsion: settings.emulsion ?? 'up',
    polarity: settings.polarity ?? 'positive',
    printerResolutionDpi: settings.printerResolutionDpi ?? 2400,
  };
}
