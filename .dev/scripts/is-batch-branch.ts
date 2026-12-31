/** Batch/landing branches: completing already-implemented work. */
export const isBatchBranch = (branch: string | undefined): boolean =>
  /(?:^|\/)(?:land-batch-|mega-batch|coordinator-land-|land-track|land-speculative)/.test(
    branch ?? '',
  ) || /wave-land(?:-|$)/.test(branch ?? '');
