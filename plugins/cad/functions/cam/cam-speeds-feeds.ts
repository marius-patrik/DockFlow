import type { CadCamMachine, CadCamTool } from '../../cad-types';
import { CAM_CUTTING_PRESETS } from './cam-catalogue';
import { camMaterialGroup } from './cam-material-group';
import { clamp } from './clamp';

/** Speeds and feeds for a tool in a workpiece material on a machine. */
export function camSpeedsFeeds(
  toolDef: CadCamTool,
  materialId: string,
  machineDef: CadCamMachine,
): { spindleRpm: number; feedMmMin: number; plungeFeedMmMin: number } {
  const preset = CAM_CUTTING_PRESETS[camMaterialGroup(materialId)];
  const toolFactor = toolDef.material === 'hss' ? 0.35 : toolDef.material === 'ceramic' ? 1.6 : 1;
  const diameter = Math.max(toolDef.diameterMm, 0.1);
  const spindleRpm = Math.round(
    clamp(
      (preset.surfaceSpeedMMin * toolFactor * 1000) / (Math.PI * diameter),
      50,
      machineDef.maxSpindleRpm,
    ),
  );
  let feed: number;
  if (toolDef.kind === 'tap') feed = spindleRpm * (toolDef.threadPitchMm ?? 1);
  else if (toolDef.kind === 'drill' || toolDef.kind === 'boring-bar')
    feed = spindleRpm * preset.drillFeedPerRevMm * clamp(diameter / 6, 0.5, 2);
  else
    feed =
      spindleRpm * Math.max(toolDef.flutes, 1) * preset.chipLoadMm * clamp(diameter / 6, 0.4, 1.6);
  const feedMmMin = Math.round(clamp(feed, 10, machineDef.maxFeedMmMin));
  return {
    spindleRpm,
    feedMmMin,
    plungeFeedMmMin: Math.round(clamp(feedMmMin * 0.35, 5, machineDef.maxFeedMmMin)),
  };
}
