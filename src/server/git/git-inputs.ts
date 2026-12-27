import { z } from 'zod';

export const branchInput = z.string().trim().min(1).max(255);
export const repoPathInput = z.string().min(1).max(1024);
export const pathsInput = z.array(repoPathInput).min(1).max(500);
