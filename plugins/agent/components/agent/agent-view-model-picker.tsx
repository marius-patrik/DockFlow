import { Tip } from '@dockflow/lib/components/Tip';
import { Input } from '@dockflow/lib/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@dockflow/lib/components/ui/select';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GatewayModels } from './agent-view';

export function ModelPicker({
  model,
  onModelChange,
  gateway,
}: {
  model: string;
  onModelChange: (model: string) => void;
  gateway: GatewayModels | undefined;
}) {
  const { t } = useTranslation();
  const models = gateway?.models ?? [];
  const [custom, setCustom] = useState(false);
  const showCustom = custom || (model !== '' && !models.includes(model));
  const selectValue = showCustom ? '__custom' : model === '' ? '__default' : model;
  const selectedLabel = showCustom ? t('customModel') : model === '' ? 'Server default' : model;
  const gatewayUp = gateway?.gateway === 'up';
  const gatewayStatus = gateway
    ? gatewayUp
      ? `Model gateway up · ${gateway.models.length} model${gateway.models.length === 1 ? '' : 's'} available`
      : t('gatewayDown')
    : null;
  // Base UI renders the trigger label from `items`; without it the
  // sentinel values leak into the trigger ("__default" in frame).
  const items: Record<string, string> = {
    __default: 'Server default',
    ...Object.fromEntries(models.map((entry) => [entry, entry])),
    __custom: t('customModel'),
  };
  return (
    // shrink-0: the picker must keep its content width in the
    // composer toolbar; a shrinkable root let the following mic
    // button overlap the trigger label in frame.
    <div className="flex shrink-0 items-center gap-1.5">
      <Select
        items={items}
        value={selectValue}
        onValueChange={(value) => {
          if (value === '__custom') {
            setCustom(true);
          } else {
            setCustom(false);
            onModelChange(value === '__default' ? '' : String(value));
          }
        }}
      >
        {/* Sizes to the model name up to a cap; the tooltip always
            carries the full name for when the cap still truncates. */}
        <Tip content={`${t('model')}: ${selectedLabel}`} side="top" repeatVisibleLabel>
          <SelectTrigger
            className="h-7 w-auto min-w-44 max-w-[min(24rem,70vw)] text-xs"
            aria-label={`${t('model')}: ${selectedLabel}`}
          >
            <SelectValue className="min-w-0 truncate" />
          </SelectTrigger>
        </Tip>
        {/* Menu sizes to its longest model name, not the trigger. */}
        <SelectContent
          align="start"
          className="w-max min-w-[min(11rem,var(--available-width))] max-w-[min(28rem,var(--available-width))]"
        >
          <SelectItem value="__default">Server default</SelectItem>
          {models.map((entry) => (
            <SelectItem key={entry} value={entry}>
              {entry}
            </SelectItem>
          ))}
          <SelectItem value="__custom">{t('customModel')}</SelectItem>
        </SelectContent>
      </Select>
      {showCustom ? (
        <Tip content={model || 'Custom model name'} side="top" repeatVisibleLabel>
          <Input
            value={model}
            onChange={(event) => onModelChange(event.target.value)}
            placeholder="model name"
            className="h-7 w-56 max-w-[min(20rem,60vw)] text-xs"
            aria-label="Custom model name"
          />
        </Tip>
      ) : null}
      {gateway && gatewayStatus ? (
        <Tip
          content={gatewayStatus}
          consequence={
            gatewayUp
              ? undefined
              : 'Sending may fail until the LiteLLM gateway (dockflow-litellm) is running.'
          }
          side="top"
        >
          <span
            role="status"
            aria-label={gatewayStatus}
            className="inline-flex shrink-0 items-center gap-1.5 text-xs"
          >
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 rounded-full ${gatewayUp ? 'bg-success' : 'bg-destructive'}`}
            />
            {gatewayUp ? null : (
              <span className="whitespace-nowrap text-destructive">{t('gatewayDown')}</span>
            )}
          </span>
        </Tip>
      ) : null}
    </div>
  );
}
