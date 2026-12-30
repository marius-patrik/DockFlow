export function summariseParticipation(all: number[], owner: number[]) {
  const totalAll = all.reduce((sum, value) => sum + value, 0);
  const totalOwner = owner.reduce((sum, value) => sum + value, 0);
  return {
    weeks: all.map((value, index) => ({ all: value, owner: owner[index] ?? 0 })),
    totalAll,
    totalOwner,
    ownerSharePercent: totalAll ? Math.round((totalOwner / totalAll) * 1000) / 10 : 0,
  };
}
