import { animationPane } from '@dockflow/plugin-slide/functions/slide-animations';
import type { Slide } from '@dockflow/plugin-slide/functions/slide-model';
import { effectXml } from './effect-xml';

/** Animation timing tree (mainSeq) for one slide, or '' if none.
 * Effects in pane order grouped by click sequence (slice 17). */
export function timingXml(slide: Slide, spids: number[]): string {
  const spidByShape = new Map(slide.shapes.map((s, i) => [s.id, spids[i]]));
  const rows = animationPane(slide).filter(
    (r) => r.entry.triggerKind === 'none' && spidByShape.get(r.shapeId) !== undefined,
  );
  if (rows.length === 0) return '';
  let nextId = 3;
  const nodeId = () => nextId++;
  const groups: (typeof rows)[] = [];
  for (const row of rows) {
    if (row.entry.start === 'on-click' || groups.length === 0) groups.push([row]);
    else groups[groups.length - 1]?.push(row);
  }
  const clickPars = groups
    .map((group) => {
      const effects = group
        .map((row, i) =>
          effectXml(
            row.entry,
            spidByShape.get(row.shapeId) as number,
            nodeId,
            i === 0
              ? 'clickEffect'
              : row.entry.start === 'after-previous'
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
