import type { BlenderAction, BlenderAnimationData } from '../scene-types';
import { uid } from './uid';

export function ensureAction(data: BlenderAnimationData, name = 'Action'): BlenderAction {
  let action = data.actions.find((entry) => entry.id === data.activeActionId);
  if (!action) {
    action = { id: uid('action'), name, fakeUser: false, stashed: false, slot: '', curves: [] };
    data.actions.push(action);
    data.activeActionId = action.id;
  }
  return action;
}
