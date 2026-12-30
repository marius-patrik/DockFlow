import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { NumericInput } from '@/components/numeric-input';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import type { Board } from '@/lib/kicad/board';
import type { BoardDesignSetup, DesignRuleSettings } from '@/lib/kicad/board-setup';
import { VIA_PROTECTION_FIELDS } from '@/lib/kicad/design-rule-settings';
import { designRuleSettingsReport } from '@/lib/kicad/design-rule-settings-report';
import { normalizeDesignRuleSettings } from '@/lib/kicad/normalize-design-rule-settings';

/**
 * Design-rule settings (slice 36): teardrops, tuning profiles and via
 * protection — the same engine `kicad.setup.designRules*` exposes to
 * agents, echoed locally for latency.
 */
export function DesignRuleSettingsSection({
  board,
  setup,
  onSetup,
}: {
  board: Board;
  setup: BoardDesignSetup;
  onSetup: (setup: BoardDesignSetup) => void;
}) {
  const { t } = useTranslation();
  const [profileName, setProfileName] = useState('');
  const [profileSubmitted, setProfileSubmitted] = useState(false);
  const [profileDelay, setProfileDelay] = useState(6);
  const [profileLayer, setProfileLayer] = useState('F.Cu');
  const [profileLayerDelay, setProfileLayerDelay] = useState(5.5);
  const profileErrors = profileSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'kicad-profile-name',
            label: t('kicadDesignRules.profileName'),
            value: profileName,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const profileNameError = profileErrors[0]?.message;
  const settings = normalizeDesignRuleSettings(setup.designRules);
  const report = designRuleSettingsReport(board, setup);
  const update = (next: DesignRuleSettings) => onSetup({ ...setup, designRules: next });
  const submitAddProfile = () => {
    setProfileSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'kicad-profile-name',
          label: t('kicadDesignRules.profileName'),
          value: profileName,
        },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    update({
      ...settings,
      tuningProfiles: [
        ...settings.tuningProfiles.filter((entry) => entry.name !== profileName.trim()),
        {
          name: profileName.trim(),
          netClasses: setup.netClasses
            .filter((netClass) => netClass.name !== 'Default')
            .map((netClass) => netClass.name),
          defaultDelayPsPerMm: profileDelay,
          layerDelayPsPerMm: profileLayer.trim()
            ? { [profileLayer.trim()]: profileLayerDelay }
            : {},
        },
      ],
    });
    setProfileName('');
    setProfileSubmitted(false);
  };
  const teardrops = settings.teardrops;

  const toggle = (label: string, checked: boolean, onChange: (checked: boolean) => void) => (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );

  const numberField = (
    label: string,
    value: number,
    min: number,
    max: number,
    onChange: (value: number) => void,
  ) => (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span>{label}</span>
      <NumericInput
        id={`design-rule-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        aria-label={label}
        className="h-7 w-24"
        min={min}
        max={max}
        step={0.1}
        value={value}
        onChange={onChange}
      />
    </div>
  );

  return (
    <div className="mt-2 border-t pt-2">
      <p className="text-xs font-medium text-muted-foreground">{t('kicadDesignRules.title')}</p>
      <p className="mt-1 text-xs font-medium text-muted-foreground">
        {t('kicadDesignRules.teardrops')}
      </p>
      <div className="mt-1 flex flex-col gap-1">
        {toggle(t('kicadDesignRules.teardropsEnabled'), teardrops.enabled, (enabled) =>
          update({ ...settings, teardrops: { ...teardrops, enabled } }),
        )}
        {toggle(t('kicadDesignRules.teardropPads'), teardrops.pads, (pads) =>
          update({ ...settings, teardrops: { ...teardrops, pads } }),
        )}
        {toggle(t('kicadDesignRules.teardropVias'), teardrops.vias, (vias) =>
          update({ ...settings, teardrops: { ...teardrops, vias } }),
        )}
        {toggle(t('kicadDesignRules.teardropCurved'), teardrops.curved, (curved) =>
          update({ ...settings, teardrops: { ...teardrops, curved } }),
        )}
        {numberField(
          t('kicadDesignRules.lengthRatio'),
          teardrops.lengthRatio,
          0.1,
          10,
          (lengthRatio) => update({ ...settings, teardrops: { ...teardrops, lengthRatio } }),
        )}
        {numberField(t('kicadDesignRules.widthRatio'), teardrops.widthRatio, 0.1, 2, (widthRatio) =>
          update({ ...settings, teardrops: { ...teardrops, widthRatio } }),
        )}
        {numberField(
          t('kicadDesignRules.maxLength'),
          teardrops.maxLengthMm,
          0.05,
          20,
          (maxLengthMm) => update({ ...settings, teardrops: { ...teardrops, maxLengthMm } }),
        )}
      </div>
      {setup.netClasses.map((netClass) => {
        const override = teardrops.perNetClass[netClass.name];
        return (
          <div key={netClass.name}>
            {toggle(
              t('kicadDesignRules.teardropClass', { name: netClass.name }),
              override?.enabled ?? teardrops.enabled,
              (enabled) =>
                update({
                  ...settings,
                  teardrops: {
                    ...teardrops,
                    perNetClass: {
                      ...teardrops.perNetClass,
                      [netClass.name]: { ...override, enabled },
                    },
                  },
                }),
            )}
          </div>
        );
      })}
      <p className="mt-1 text-xs text-muted-foreground">
        {t('kicadDesignRules.teardropPlan', {
          pads: report.teardropCounts.pads,
          vias: report.teardropCounts.vias,
        })}
      </p>

      <p className="mt-2 text-xs font-medium text-muted-foreground">
        {t('kicadDesignRules.tuningProfiles')}
      </p>
      {settings.tuningProfiles.map((profile) => (
        <div key={profile.name} className="flex items-center justify-between gap-2 text-xs">
          <span className="min-w-0 truncate">
            {profile.name}: {profile.defaultDelayPsPerMm}ps/mm
            {Object.entries(profile.layerDelayPsPerMm)
              .map(([layer, delay]) => ` · ${layer} ${delay}`)
              .join('')}
            {profile.netClasses.length > 0 ? ` · ${profile.netClasses.join(', ')}` : ''}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() =>
              update({
                ...settings,
                tuningProfiles: settings.tuningProfiles.filter(
                  (entry) => entry.name !== profile.name,
                ),
              })
            }
          >
            {t('kicadDesignRules.removeProfile')}
          </Button>
        </div>
      ))}
      <div className="mt-1 flex flex-col gap-1">
        <FormErrorSummary errors={profileErrors} />
        <label htmlFor="kicad-profile-name" className="text-xs">
          {t('kicadDesignRules.profileName')}
          <RequiredMark />
        </label>
        <Input
          id="kicad-profile-name"
          className="h-7"
          placeholder={t('kicadDesignRules.profileName')}
          aria-required
          aria-invalid={profileNameError ? true : undefined}
          aria-describedby={profileNameError ? 'kicad-profile-name-error' : undefined}
          value={profileName}
          onChange={(event) => setProfileName(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && submitAddProfile()}
        />
        {profileNameError ? (
          <p id="kicad-profile-name-error" className="text-xs text-destructive">
            {profileNameError}
          </p>
        ) : null}
        {numberField(t('kicadDesignRules.defaultDelay'), profileDelay, 0.1, 100, setProfileDelay)}
        <div className="flex gap-1">
          <Input
            className="h-7"
            aria-label={t('kicadDesignRules.layer')}
            value={profileLayer}
            onChange={(event) => setProfileLayer(event.target.value)}
          />
          <NumericInput
            id="design-rule-profile-layer-delay"
            aria-label={t('kicadDesignRules.layer')}
            className="h-7 w-24"
            min={0.1}
            max={100}
            step={0.1}
            value={profileLayerDelay}
            onChange={setProfileLayerDelay}
          />
        </div>
        <Button type="button" size="sm" onClick={submitAddProfile}>
          {t('kicadDesignRules.addProfile')}
        </Button>
      </div>
      {report.delays.slice(0, 6).map((entry) => (
        <p key={entry.net} className="text-xs text-muted-foreground">
          {entry.net}: {entry.lengthMm.toFixed(1)}mm · {entry.delayPs.toFixed(0)}ps
          {entry.profile ? ` (${entry.profile})` : ` (${t('kicadDesignRules.fallbackDelay')})`}
        </p>
      ))}

      <p className="mt-2 text-xs font-medium text-muted-foreground">
        {t('kicadDesignRules.viaProtection')}
      </p>
      {(['front', 'back'] as const).map((side) => (
        <div key={side} className="mt-1 flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">
            {t(side === 'front' ? 'kicadDesignRules.front' : 'kicadDesignRules.back')}
          </p>
          {VIA_PROTECTION_FIELDS.map((field) => (
            <div key={field}>
              {toggle(
                t(`kicadDesignRules.${field}`),
                settings.viaProtection[side][field],
                (checked) =>
                  update({
                    ...settings,
                    viaProtection: {
                      ...settings.viaProtection,
                      [side]: { ...settings.viaProtection[side], [field]: checked },
                    },
                  }),
              )}
            </div>
          ))}
        </div>
      ))}
      {setup.netClasses
        .filter((netClass) => netClass.name !== 'Default')
        .map((netClass) => {
          const override = settings.viaProtection.perNetClass[netClass.name];
          return (
            <div key={netClass.name}>
              {toggle(
                t('kicadDesignRules.viaFillingClass', { name: netClass.name }),
                override?.front?.filling ?? settings.viaProtection.front.filling,
                (filling) =>
                  update({
                    ...settings,
                    viaProtection: {
                      ...settings.viaProtection,
                      perNetClass: {
                        ...settings.viaProtection.perNetClass,
                        [netClass.name]: {
                          ...override,
                          front: { ...override?.front, filling },
                          back: { ...override?.back, filling },
                        },
                      },
                    },
                  }),
              )}
            </div>
          );
        })}
      <p className="mt-1 text-xs text-muted-foreground">
        {t('kicadDesignRules.viaCounts', {
          tented: report.viaProtectionCounts.tented,
          covered: report.viaProtectionCounts.covered,
          plugged: report.viaProtectionCounts.plugged,
          filled: report.viaProtectionCounts.filled,
        })}
      </p>
    </div>
  );
}
