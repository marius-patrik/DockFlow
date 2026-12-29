import { z } from 'zod';

export const MAX_XLSX_BYTES = 64 * 1024 * 1024;
export const nameInput = z.string().trim().min(1).max(300);
