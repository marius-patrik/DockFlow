import type { Slide } from '../../lib/slide-model';
import { effectXml } from './effect-xml';

/** Entrance-animation timing tree (mainSeq) for one slide, or '' if none. */
export function timingXml(slide: Slide, spids: number[]): string {
  const animated = slide.shapes
    .map((shape, i) => ({ shape, spid: spids[i] }))
    .filter(({ shape, spid }) => shape.animation.effect !== 'none' && spid !== undefined);
  if (animated.length === 0) return '';
  let nextId = 3;
  const nodeId = () => nextId++;
  const groups: (typeof animated)[] = [];
  for (const item of animated) {
    if (item.shape.animation.start === 'on-click' || groups.length === 0) groups.push([item]);
    else groups[groups.length - 1].push(item);
  }
  const clickPars = groups
    .map((group) => {
      const effects = group
        .map((item, i) =>
          effectXml(
            item.shape,
            item.spid as number,
            nodeId,
            i === 0
              ? 'clickEffect'
              : item.shape.animation.start === 'after-previous'
                ? 'afterEffect'
                : 'withEffect',
          ),
        )
        .join('');
      return `<p:par><p:cTn id="${nodeId()}" fill="hold"><p:stCondLst><p:cond delay="indefinite" evt="onClick"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:stCondLst><p:childTnLst><p:par><p:cTn id="${nodeId()}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${effects}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`;
    })
    .join('');
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${clickPars}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrevClick" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onClick" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;
}
