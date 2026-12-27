import { t } from '../procedure';
import { captureContextProcedure } from './capture-procedure';
import { mentionsContextProcedure } from './mentions-procedure';
import { prepareContextProcedure } from './prepare-procedure';
import { sendContextProcedure } from './send-procedure';

export const contextRouter = t.router({
  prepare: prepareContextProcedure,
  capture: captureContextProcedure,
  mentions: mentionsContextProcedure,
  send: sendContextProcedure,
});
