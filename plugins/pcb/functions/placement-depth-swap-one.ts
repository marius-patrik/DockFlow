import type { FootprintInstance } from './board';
import type { FootprintTemplateInput, SwapReport } from './placement-depth';
import { newUuid } from './schematic';

export function swapOne(
  fp: FootprintInstance,
  template: FootprintTemplateInput,
): { footprint: FootprintInstance; report: SwapReport } {
  const oldByNumber = new Map(fp.pads.map((pad) => [pad.number, pad]));
  const newNumbers = new Set(template.pads.map((pad) => pad.number));
  const pads = template.pads.map((pad) => {
    const old = oldByNumber.get(pad.number);
    return {
      ...pad,
      layers: [...pad.layers],
      netId: old?.netId ?? 0,
      ...(old?.uuid ? { uuid: old.uuid } : { uuid: newUuid() }),
    };
  });
  const removed = fp.pads.filter((pad) => !newNumbers.has(pad.number));
  return {
    footprint: {
      ...fp,
      libId: template.libId,
      pads,
      courtyardWidth: template.courtyardWidth,
      courtyardHeight: template.courtyardHeight,
    },
    report: {
      uuid: fp.uuid,
      reference: fp.reference,
      fromLibId: fp.libId,
      toLibId: template.libId,
      padsKept: pads.filter((pad) => oldByNumber.has(pad.number)).length,
      padsAdded: template.pads.filter((pad) => !oldByNumber.has(pad.number)).map((p) => p.number),
      padsRemoved: removed.map((pad) => pad.number),
      netsDropped: [...new Set(removed.map((pad) => pad.netId).filter(Boolean))],
      skippedLocked: false,
    },
  };
}
