let generativeJobCounter = 0;

/** Job id counters live in shared; parts bump via these (import bindings are read-only). */
export const nextGenerativeJobId = () => `gen-job-${++generativeJobCounter}`;
