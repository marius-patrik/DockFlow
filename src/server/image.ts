import { imageProceduresPart01 } from './image/part-01';
import { imageProceduresPart02 } from './image/part-02';
import { imageProceduresPart03 } from './image/part-03';
import { imageProceduresPart04 } from './image/part-04';
import { imageProceduresPart05 } from './image/part-05';
import { imageProceduresPart06 } from './image/part-06';
import { imageProceduresPart07 } from './image/part-07';
import { imageProceduresPart08 } from './image/part-08';
import { imageProceduresPart09 } from './image/part-09';
import { imageProceduresPart10 } from './image/part-10';
import { imageProceduresPart11 } from './image/part-11';
import { t } from './procedure';

/** Image editor router. Every procedure auto-exposes as an MCP tool
 * (dockflow_image_*) via build-tool-registry introspection. Split into
 * procedure-record parts under ./image/ so no single file is a
 * god-file; shared store/helpers/inputs live in ./image/shared.ts. */
export const imageRouter = t.router({
  ...imageProceduresPart01,
  ...imageProceduresPart02,
  ...imageProceduresPart03,
  ...imageProceduresPart04,
  ...imageProceduresPart05,
  ...imageProceduresPart06,
  ...imageProceduresPart07,
  ...imageProceduresPart08,
  ...imageProceduresPart09,
  ...imageProceduresPart10,
  ...imageProceduresPart11,
});
