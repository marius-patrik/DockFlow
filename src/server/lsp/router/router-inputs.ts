import { z } from 'zod';

export const pathInput = z.string().min(1).max(1024);
export const positionInput = z.object({
  path: pathInput,
  line: z.number().int().min(0).max(1_000_000),
  character: z.number().int().min(0).max(100_000),
});
export const rangeInput = z.object({
  start: z.object({ line: z.number().int().min(0), character: z.number().int().min(0) }),
  end: z.object({ line: z.number().int().min(0), character: z.number().int().min(0) }),
});
export const RESULT_CAP = 100;
