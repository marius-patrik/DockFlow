export function profileDevelopedLength(profile: Array<[number, number]>): number {
  let developed = 0;
  for (let i = 1; i < profile.length; i++) {
    developed += Math.hypot(
      (profile[i]?.[0] ?? 0) - (profile[i - 1]?.[0] ?? 0),
      (profile[i]?.[1] ?? 0) - (profile[i - 1]?.[1] ?? 0),
    );
  }
  return developed;
}
