let camJobCounter = 0;

export const nextCamJobId = () => `cam-job-${++camJobCounter}`;
