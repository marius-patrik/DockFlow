/** Remote `dev` is pushed to directly. */
export function landingRemote(): string {
  return process.env.DOCKFLOW_LAND_REMOTE ?? 'origin';
}
