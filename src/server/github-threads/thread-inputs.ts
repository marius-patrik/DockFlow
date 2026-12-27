import { z } from 'zod';
import { ownerRepoInput } from '../github';

export const threadInput = ownerRepoInput.extend({ number: z.number().int().positive() });
export const loginInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub login');
export const labelNameInput = z.string().trim().min(1).max(100);
export const colorInput = z
  .string()
  .trim()
  .regex(/^#?[0-9a-fA-F]{6}$/, 'Colour is a 6-digit hex value')
  .transform((value) => value.replace('#', '').toLowerCase());
export const reactionInput = z.enum([
  '+1',
  '-1',
  'laugh',
  'confused',
  'heart',
  'hooray',
  'rocket',
  'eyes',
]);
export const lockReasonInput = z.enum(['off-topic', 'too heated', 'resolved', 'spam']);
