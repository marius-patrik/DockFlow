import { newId, type VectorNode } from './model';

export const containerGroup = (
  name: string,
  children: VectorNode[],
  patch: Partial<Extract<VectorNode, { kind: 'group' }>>,
): VectorNode => ({
  kind: 'group',
  id: newId('group'),
  name,
  children,
  appearance: { items: [], opacity: 1 },
  visible: true,
  locked: false,
  ...patch,
});
