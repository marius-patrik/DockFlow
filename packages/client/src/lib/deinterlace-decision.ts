import type { CadenceAnalysis, DeinterlaceSetting } from './video-streaming';

export function deinterlaceDecision(
  setting: DeinterlaceSetting,
  analysis: CadenceAnalysis,
): { mode: string; reason: string } {
  if (setting === 'off') return { mode: 'off', reason: 'Deinterlace disabled by override' };
  if (setting !== 'auto') return { mode: setting, reason: 'Manual deinterlace mode override' };
  if (analysis.interlaced) {
    return {
      mode: analysis.telecineHint ? 'detelecine' : 'bwdif',
      reason: `Auto-detected ${analysis.fieldOrder.toUpperCase()} interlace`,
    };
  }
  return { mode: 'off', reason: 'Auto: source is progressive, deinterlace not needed' };
}
