import type { probeAudio } from './probe-audio';

export type ProbeResult = NonNullable<Awaited<ReturnType<typeof probeAudio>>>;
