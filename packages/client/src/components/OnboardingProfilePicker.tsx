import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { getSettingsValues } from '@/lib/get-settings-values';
import { buildProfilePicker } from '@/lib/profile-picker/build-profile-picker';
import {
  allProfiles,
  ensureAllBuiltinProfiles,
  parseProfileState,
  profileActivationPatch,
} from '@/lib/theme-stack';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';

/**
 * Profile picker on the first-run welcome surface (UX phase 14,
 * .agents/requirements/ux-phase14.md). Live preview is the real shell:
 * choosing a card activates the profile through the same patch path
 * as Settings → Profiles, so everything around the picker restyles
 * instantly. Cards are manifest data over one shared component —
 * no profile special cases. Activation never changes userProfiles,
 * so no profile-folder sync is needed here.
 */
export function OnboardingProfilePicker() {
  const { t } = useTranslation();
  const rawState = useSetting<unknown>('appearance.profileState');
  const state = useMemo(() => parseProfileState(rawState), [rawState]);
  const entries = buildProfilePicker({
    profiles: allProfiles(state).map((profile) => profile.manifest),
    activeProfileId: state.activeProfileId,
  });

  const activate = async (profileId: string) => {
    // Non-default built-in layers lazy-load (perf budget): preload the
    // whole inheritance chain first, exactly like Settings → Profiles,
    // or the activation patch resolves an empty stack and the card
    // only flips the active id without applying the look.
    await ensureAllBuiltinProfiles();
    // Re-read live values/state after the await so a concurrent
    // settings change during the load is not clobbered.
    const values = getSettingsValues();
    const freshState = parseProfileState(values['appearance.profileState']);
    const patch = profileActivationPatch(values, freshState, profileId);
    if (patch) updateSettingsValues(patch);
  };

  return (
    <section
      className="pointer-events-auto flex w-full flex-col gap-1.5 pt-1"
      aria-label={t('launchpad.profileTitle')}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h2 className="text-start text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t('launchpad.profileTitle')}
        </h2>
        <p className="text-xs text-muted-foreground">{t('launchpad.profileHint')}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 min-shell:grid-cols-3">
        {entries.map((entry) => (
          <Button
            variant="secondary"
            size="default"
            key={entry.id}
            type="button"
            aria-pressed={entry.active}
            data-highlight-active={entry.active || undefined}
            data-profile-picker={entry.id}
            onClick={() => activate(entry.id)}
            className={`flex min-w-0 shrink flex-col items-start gap-0.5 rounded-lg border px-2.5 py-1.5 text-start whitespace-normal transition-colors focus-visible:outline-(length:--ring-width) focus-visible:outline-ring ${
              entry.active
                ? 'border-ring'
                : 'border-border bg-card text-card-foreground hover:bg-accent hover:text-accent-foreground'
            }`}
          >
            <span className="flex w-full items-center justify-between gap-2">
              <span className="truncate text-sm font-medium">{entry.label}</span>
              {entry.active ? (
                <span className="shrink-0 text-xs font-medium">{t('launchpad.profileActive')}</span>
              ) : null}
            </span>
            {entry.description ? (
              <span className="line-clamp-2 w-full text-xs leading-ui text-muted-foreground">
                {entry.description}
              </span>
            ) : null}
          </Button>
        ))}
      </div>
    </section>
  );
}
