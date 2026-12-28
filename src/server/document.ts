import { t } from './procedure';
import { documentProceduresPart01 } from './document/part-01';
import { documentProceduresPart02 } from './document/part-02';
import { documentProceduresPart03 } from './document/part-03';

/** Split into procedure-record parts under ./document/ so no single file is a god-file; shared helpers/inputs in ./document/shared.ts. */
export const documentRouter = t.router({
  ...documentProceduresPart01,
  ...documentProceduresPart02,
  ...documentProceduresPart03,
});
