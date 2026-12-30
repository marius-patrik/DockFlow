import { z } from 'zod';
import { jsonValueWithinBytes } from '../json-value-within-bytes';

export const roleInput = z.string().min(1).max(32);
export const partsInput = z.array(jsonValueWithinBytes(16 * 1024 * 1024)).max(1000);
