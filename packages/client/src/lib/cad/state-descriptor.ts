import { CAD_STATE_DESCRIPTORS, type CadStateDescriptor, type CadStateId } from './accessibility';

export function stateDescriptor(id: CadStateId): CadStateDescriptor {
  return (
    CAD_STATE_DESCRIPTORS.find((entry) => entry.id === id) ??
    (CAD_STATE_DESCRIPTORS[9] as CadStateDescriptor)
  );
}
