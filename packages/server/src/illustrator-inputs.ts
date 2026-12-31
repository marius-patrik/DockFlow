import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';

/** Shared illustrator procedure inputs (see illustrator.ts). */
const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
export const documentInput = jsonObjectWithinBytes(MAX_DOCUMENT_BYTES);
export const nameInput = z.string().trim().min(1).max(200);
export const ringsInput = z.array(z.array(z.tuple([z.number(), z.number()])).max(20000)).max(512);
