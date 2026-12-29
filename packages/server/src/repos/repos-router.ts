import { t } from '../procedure';
import { cloneProcedure } from './clone-procedure';
import { discoveryProcedures } from './discovery-procedures';
import { selectionProcedures } from './selection-procedures';

export const reposRouter = t.router({
  ...selectionProcedures,
  ...discoveryProcedures,
  ...cloneProcedure,
});
