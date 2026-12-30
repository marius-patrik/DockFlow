import { VIA_TYPE_CYCLE, type ViaType } from './routing-types';

export const nextViaType = (type: ViaType): ViaType =>
  VIA_TYPE_CYCLE[(VIA_TYPE_CYCLE.indexOf(type) + 1) % VIA_TYPE_CYCLE.length] as ViaType;
