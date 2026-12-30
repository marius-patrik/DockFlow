import type { CadActivityEntry, CadCollaborationState } from './collaboration';

export function appendCadActivity(
  state: CadCollaborationState,
  entry: Omit<CadActivityEntry, 'id' | 'createdAt'>,
  id: string,
): CadCollaborationState {
  return {
    ...state,
    activity: [{ ...entry, id, createdAt: new Date().toISOString() }, ...state.activity].slice(
      0,
      200,
    ),
    updatedAt: new Date().toISOString(),
  };
}
