import './register-cad-host';
import { cadProceduresPart01 } from './cad/part-01';
import { cadProceduresPart02 } from './cad/part-02';
import { cadProceduresPart03 } from './cad/part-03';
import { cadProceduresPart04 } from './cad/part-04';
import { t } from './procedure';

/** Split into procedure-record parts under ./cad/ so no single file is a god-file; shared helpers/inputs in ./cad/shared.ts. */
export const cadRouter = t.router({
  ...cadProceduresPart01,
  ...cadProceduresPart02,
  ...cadProceduresPart03,
  ...cadProceduresPart04,
});
