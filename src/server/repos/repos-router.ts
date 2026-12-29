import { t } from '../procedure';
import { cloneProcedure } from './clone-procedure';
import { discoveryProcedures } from './discovery-procedures';
import { removeCloneProcedure } from './remove-clone-procedure';
import { selectionProcedures } from './selection-procedures';

export const reposRouter = t.router({
  ...selectionProcedures,
  ...discoveryProcedures,
  ...cloneProcedure,
  ...removeCloneProcedure,
});
