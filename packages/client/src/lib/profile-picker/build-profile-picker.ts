/**
 * Onboarding profile picker ordering (UX phase 14,
 * .agents/requirements/ux-phase14.md): the six built-ins in canonical order,
 * then user profiles in stored order. Pure — manifest data in,
 * picker entries out; activation lives in the component.
 */

export interface ProfilePickerEntry {
  id: string;
  label: string;
  description: string;
  active: boolean;
}

const BUILTIN_ORDER = ['dockflow', 'vscode', 'claude', 'chatgpt', 'macos', 'windows'];

export function buildProfilePicker(input: {
  profiles: { id: string; label: string; description?: string | undefined }[];
  activeProfileId: string | null;
}): ProfilePickerEntry[] {
  const seen = new Set<string>();
  const usable = input.profiles.filter((profile) => {
    if (!profile.id.trim() || !profile.label.trim() || seen.has(profile.id)) return false;
    seen.add(profile.id);
    return true;
  });
  const rank = (id: string) => {
    const index = BUILTIN_ORDER.indexOf(id);
    return index === -1 ? BUILTIN_ORDER.length : index;
  };
  return usable
    .map((profile, index) => ({ profile, index }))
    .sort((a, b) => rank(a.profile.id) - rank(b.profile.id) || a.index - b.index)
    .map(({ profile }) => ({
      id: profile.id,
      label: profile.label.trim(),
      description: profile.description?.trim() ?? '',
      active: profile.id === input.activeProfileId,
    }));
}
