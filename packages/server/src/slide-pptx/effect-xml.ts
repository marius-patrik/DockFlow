import { motionPathSvg } from '@dockflow/plugin-slide/functions/slide-animations';
import type { SlideAnimationEntry } from '@dockflow/plugin-slide/functions/slide-model';
import { ANIMATION_PRESET_IDS, PRESET_CLASS } from './animation-preset-ids';

/** One preset effect node (slice 17): entr/emph/exit via animEffect,
 * motion path via animMotion with the recorded path points. */
export function effectXml(
  entry: SlideAnimationEntry,
  spid: number,
  nodeId: () => number,
  nodeType: string,
): string {
  const preset = ANIMATION_PRESET_IDS[`${entry.category}:${entry.effect}`] ?? 10;
  const presetClass = PRESET_CLASS[entry.category] ?? 'entr';
  const repeat =
    entry.repeatCount === -1 || entry.repeatCount === -2
      ? ' repeatCount="indefinite"'
      : entry.repeatCount > 0
        ? ` repeatCount="${entry.repeatCount + 1}"`
        : '';
  const accel = entry.smoothStartPct > 0 ? ` accel="${entry.smoothStartPct * 1000}"` : '';
  const decel = entry.smoothEndPct > 0 ? ` decel="${entry.smoothEndPct * 1000}"` : '';
  const setId = nodeId();
  const animId = nodeId();
  const visibility =
    entry.category === 'entrance' || entry.category === 'exit'
      ? `<p:set><p:cBhv><p:cTn id="${setId}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhv><p:to><p:strVal val="${entry.category === 'exit' ? 'hidden' : 'visible'}"/></p:to></p:set>`
      : '';
  const body =
    entry.category === 'path'
      ? `<p:animMotion origin="layout" ptsTypes="" rAng="0" path="${motionPathSvg(entry, 1).replace(/"/g, '')}"><p:cBhv><p:cTn id="${animId}" dur="${entry.durationMs}"${repeat}${accel}${decel}/></p:cBhv><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:animMotion>`
      : `<p:animEffect transition="${entry.category === 'exit' ? 'out' : 'in'}" filter="fade"><p:cBhv><p:cTn id="${animId}" dur="${entry.durationMs}"${repeat}${accel}${decel}/></p:cBhv><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:animEffect>`;
  return `<p:par><p:cTn id="${nodeId()}" presetID="${preset}" presetClass="${presetClass}" presetSubtype="0" fill="hold" grpId="0" nodeType="${nodeType}"><p:stCondLst><p:cond delay="${entry.delayMs}"/></p:stCondLst><p:childTnLst>${visibility}${body}</p:childTnLst></p:cTn></p:par>`;
}
