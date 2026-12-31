import { useEffect, useId } from 'react';
import { listeners, type OmnibarContribution, omnibarState, registrations } from './omnibar';

let nextSeq = 0;

function emit() {
  omnibarState.version += 1;
  for (const listener of listeners) listener();
}

function signatureOf(matchers: string[], contribution: OmnibarContribution): string {
  const {
    placeholder,
    modeLabel,
    value,
    multiline,
    submitLabel,
    clearOnSubmit,
    selectOnFocus,
    disabled,
    inputType,
    emptySuggestionsLabel,
  } = contribution;
  return JSON.stringify({
    matchers,
    placeholder,
    modeLabel,
    value,
    multiline: Boolean(multiline),
    submitLabel,
    clearOnSubmit: Boolean(clearOnSubmit),
    selectOnFocus: Boolean(selectOnFocus),
    disabled: Boolean(disabled),
    inputType,
    emptySuggestionsLabel,
    hasSubmit: Boolean(contribution.onSubmit),
    hasSuggestions: Boolean(contribution.suggestions),
  });
}

/**
 * Register this component's omnibar contribution for a panel instance.
 * `panelIdOrPrefix` is an exact Dockview panel id, a 'prefix:' matcher for
 * per-instance panels, or an array of either. Pass `null` to withdraw.
 */
export function useOmnibarContribution(
  panelIdOrPrefix: string | string[],
  contribution: OmnibarContribution | null,
) {
  const instanceKey = useId();
  const matchers = Array.isArray(panelIdOrPrefix) ? panelIdOrPrefix : [panelIdOrPrefix];
  const signature = contribution ? signatureOf(matchers, contribution) : null;

  // Runs after every render: always store the latest closures, but only
  // notify subscribers when the visible structure actually changed.
  useEffect(() => {
    if (!contribution || signature === null) {
      if (registrations.delete(instanceKey)) emit();
      return;
    }
    const existing = registrations.get(instanceKey);
    registrations.set(instanceKey, {
      matchers,
      contribution,
      signature,
      seq: existing?.seq ?? nextSeq++,
    });
    if (!existing || existing.signature !== signature) emit();
  });

  useEffect(
    () => () => {
      if (registrations.delete(instanceKey)) emit();
    },
    [instanceKey],
  );
}
