import { z } from 'zod';

const MAX_PAYLOAD_BYTES = 256 * 1024;
export const MAX_BULK_ITEMS = 2000;

export const base64Input = z
  .string()
  .min(1)
  .max(MAX_PAYLOAD_BYTES)
  .regex(/^[A-Za-z0-9+/=]+$/, 'Expected base64');
export const idInput = z.string().uuid();
export const itemTypeInput = z.enum(['login', 'passkey', 'otp', 'card', 'identity', 'note', 'key']);
export const kdfParamsInput = z.object({
  algorithm: z.literal('argon2id'),
  t: z.number().int().min(1).max(10),
  m: z
    .number()
    .int()
    .min(8 * 1024)
    .max(1024 * 1024),
  p: z.number().int().min(1).max(8),
  dkLen: z.literal(32),
  version: z.literal(1),
});

export const itemFields = {
  type: itemTypeInput,
  title: z.string().max(500),
  username: z.string().max(500),
  urls: z.array(z.string().max(2048)).max(20),
  folder: z.string().max(200),
  tags: z.array(z.string().max(100)).max(50),
  favourite: z.boolean(),
  encryptedPayload: base64Input,
};
