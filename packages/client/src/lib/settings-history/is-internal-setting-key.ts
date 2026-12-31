/** Internal bookkeeping records, not user settings: the profile-state
 * blob embeds every profile snapshot, and reverting it would corrupt
 * the stack it describes, so it never enters history. */
export function isInternalSettingKey(key: string): boolean {
  return key === 'appearance.profileState';
}
