import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Label } from '@dockflow/lib/components/ui/label';
import { Slider } from '@dockflow/lib/components/ui/slider';
import { Switch } from '@dockflow/lib/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@dockflow/lib/components/ui/tabs';
import {
  DEFAULT_GENERATOR_OPTIONS,
  type GeneratorOptions,
  generatePassphrase,
  generatePassword,
} from '@dockflow/plugin-keychain/functions/keychain-crypto';
import { Dices } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyButton, StrengthMeter } from './fields';
import { RefreshCw } from './icon';

/**
 * Password / passphrase generator dialog. `onUse` (optional) receives the
 * generated value — e.g. filling the login editor's password field.
 */
export function PasswordGeneratorDialog({
  open,
  onOpenChange,
  clipboardClearSeconds,
  onUse,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clipboardClearSeconds: number;
  onUse?: (password: string) => void;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'password' | 'passphrase'>('password');
  const [options, setOptions] = useState<GeneratorOptions>(DEFAULT_GENERATOR_OPTIONS);
  const [wordCount, setWordCount] = useState(5);
  const [value, setValue] = useState('');

  const regenerate = useCallback(() => {
    try {
      setValue(mode === 'password' ? generatePassword(options) : generatePassphrase(wordCount));
    } catch {
      setValue('');
    }
  }, [mode, options, wordCount]);

  useEffect(() => {
    if (open) regenerate();
  }, [open, regenerate]);

  const toggle = (key: keyof GeneratorOptions) => (checked: boolean) =>
    setOptions((current) => ({ ...current, [key]: checked }));

  const switches: Array<{ key: keyof GeneratorOptions; label: string }> = [
    {
      key: 'lowercase',
      label: t('keychain.generator.lowercase', { defaultValue: 'Lowercase a–z' }),
    },
    {
      key: 'uppercase',
      label: t('keychain.generator.uppercase', { defaultValue: 'Uppercase A–Z' }),
    },
    { key: 'digits', label: t('keychain.generator.digits', { defaultValue: 'Digits 0–9' }) },
    { key: 'symbols', label: t('keychain.generator.symbols', { defaultValue: 'Symbols !@#$…' }) },
    {
      key: 'avoidAmbiguous',
      label: t('keychain.generator.avoidAmbiguous', { defaultValue: 'Avoid ambiguous (Il1O0)' }),
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Dices className="size-4" />
            {t('keychain.generator.title', { defaultValue: 'Password generator' })}
          </DialogTitle>
          <DialogDescription>
            {t('keychain.generator.description', {
              defaultValue: 'Generated locally with a cryptographic random source.',
            })}
          </DialogDescription>
        </DialogHeader>

        <Tabs value={mode} onValueChange={(next) => setMode(next as typeof mode)}>
          <TabsList>
            <TabsTrigger value="password">
              {t('keychain.generator.password', { defaultValue: 'Password' })}
            </TabsTrigger>
            <TabsTrigger value="passphrase">
              {t('keychain.generator.passphrase', { defaultValue: 'Passphrase' })}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-1.5">
          <span className="min-w-0 flex-1 font-mono text-sm break-all">{value || '—'}</span>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-6 shrink-0"
            aria-label={t('keychain.generator.regenerate', { defaultValue: 'Regenerate' })}
            onClick={regenerate}
          >
            <RefreshCw className="size-3.5" />
          </Button>
          <CopyButton
            value={value}
            label={t('keychain.generator.copy', { defaultValue: 'Copy generated password' })}
            clipboardClearSeconds={clipboardClearSeconds}
          />
        </div>
        <StrengthMeter password={value} />

        {mode === 'password' ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <Label htmlFor="keychain-generator-length" className="w-28 shrink-0 text-xs">
                {t('keychain.generator.length', { defaultValue: 'Length' })}: {options.length}
              </Label>
              <Slider
                id="keychain-generator-length"
                aria-label={t('keychain.generator.length', { defaultValue: 'Length' })}
                value={[options.length]}
                min={8}
                max={64}
                step={1}
                onValueChange={(next) =>
                  setOptions((current) => ({
                    ...current,
                    length: Array.isArray(next) ? next[0] : next,
                  }))
                }
              />
            </div>
            {switches.map(({ key, label }) => (
              <div key={key} className="flex items-center justify-between gap-3">
                <Label htmlFor={`keychain-generator-${key}`} className="text-xs">
                  {label}
                </Label>
                <Switch
                  id={`keychain-generator-${key}`}
                  size="sm"
                  checked={Boolean(options[key])}
                  onCheckedChange={toggle(key)}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Label htmlFor="keychain-generator-words" className="w-28 shrink-0 text-xs">
              {t('keychain.generator.words', { defaultValue: 'Words' })}: {wordCount}
            </Label>
            <Slider
              id="keychain-generator-words"
              aria-label={t('keychain.generator.words', { defaultValue: 'Words' })}
              value={[wordCount]}
              min={3}
              max={10}
              step={1}
              onValueChange={(next) => setWordCount(Array.isArray(next) ? next[0] : next)}
            />
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('keychain.close', { defaultValue: 'Close' })}
          </Button>
          {onUse ? (
            <Button
              disabled={!value}
              onClick={() => {
                onUse(value);
                onOpenChange(false);
              }}
            >
              {t('keychain.generator.use', { defaultValue: 'Use password' })}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
