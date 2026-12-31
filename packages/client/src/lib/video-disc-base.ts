import { upper } from './video-disc-upper';

export const base = (p: string) => upper(p).split('/').pop() ?? '';
