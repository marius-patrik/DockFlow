import { t } from './procedure';
import { presentationsProceduresPart01 } from './presentations/part-01';
import { presentationsProceduresPart02 } from './presentations/part-02';
import { presentationsProceduresPart03 } from './presentations/part-03';
import { presentationsProceduresPart04 } from './presentations/part-04';

/** Split into procedure-record parts under ./presentations/ so no single file is a god-file; shared helpers/inputs in ./presentations/shared.ts. */
export const presentationsRouter = t.router({
  ...presentationsProceduresPart01,
  ...presentationsProceduresPart02,
  ...presentationsProceduresPart03,
  ...presentationsProceduresPart04,
});
