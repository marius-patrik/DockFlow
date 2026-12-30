/** Mutable account identity shared by the split account-epoch units. */
export const accountEpochState: { accountId: string | null; epoch: number } = {
  accountId: null,
  epoch: 0,
};
