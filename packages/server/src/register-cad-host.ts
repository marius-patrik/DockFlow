import {
  contrastRatio,
  hexToRgb,
  nextListIndex,
  reducedMotionDecision,
  typeaheadIndex,
} from '@dockflow/client/lib/music-accessibility';
import type { CadPcbHelpers } from '@dockflow/plugin-cad/components/cad-host/cad-host-types';
import { registerCadHost } from '@dockflow/plugin-cad/components/cad-host/register-cad-host';
import { exportIdf, exportStep } from '@dockflow/plugin-pcb/functions/interchange';
import { boardOutline, componentHeight } from '@dockflow/plugin-pcb/functions/view3d';

/**
 * Register the server's half of the cad host: the plugin-pcb board
 * functions and music-accessibility helpers the cad
 * electronics/accessibility functions call through the typed cad
 * host (never a plugin->plugin edge). Imported by the cad router
 * before its procedure parts, so registration happens before any
 * procedure runs. The pcb helpers cast once: the plugin declares
 * the board fields the electronics engine reads.
 */
registerCadHost({
  pcb: {
    boardOutline: boardOutline as unknown as CadPcbHelpers['boardOutline'],
    componentHeight,
    exportIdf: exportIdf as unknown as CadPcbHelpers['exportIdf'],
    exportStep: exportStep as unknown as CadPcbHelpers['exportStep'],
  },
  music: {
    contrastRatio,
    hexToRgb,
    reducedMotionDecision,
    nextListIndex,
    typeaheadIndex,
  },
});
