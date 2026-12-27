import type { SlideShape } from '../../lib/slide-model';
import { ANIMATION_PRESET_IDS } from './animation-preset-ids';

export function effectXml(
  shape: SlideShape,
  spid: number,
  nodeId: () => number,
  nodeType: string,
): string {
  const a = shape.animation;
  const preset = ANIMATION_PRESET_IDS[a.effect] ?? 10;
  const filter =
    a.effect === 'wipe'
      ? 'wipe(left)'
      : a.effect === 'zoom'
        ? 'fade'
        : a.effect === 'fly-in'
          ? 'fade'
          : 'fade';
  const setId = nodeId();
  const animId = nodeId();
  return `<p:par><p:cTn id="${nodeId()}" presetID="${preset}" presetClass="entr" presetSubtype="0" fill="hold" grpId="0" nodeType="${nodeType}"><p:stCondLst><p:cond delay="${a.delayMs}"/></p:stCondLst><p:childTnLst><p:set><p:cBhv><p:cTn id="${setId}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhv><p:to><p:strVal val="visible"/></p:to></p:set><p:animEffect transition="in" filter="${filter}"><p:cBhv><p:cTn id="${animId}" dur="${a.durationMs}"/></p:cBhv><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:animEffect></p:childTnLst></p:cTn></p:par>`;
}
