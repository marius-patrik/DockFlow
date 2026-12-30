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
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Select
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
        <SelectTrigger className="h-7 w-44 text-xs" aria-label={t('model')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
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
        <Input
          value={model}
          onChange={(event) => onModelChange(event.target.value)}
          placeholder="model name"
          className="h-7 w-40 text-xs"
          aria-label="Custom model name"
        />
      ) : null}
      {gateway ? (
        <span
          role="img"
          className={`size-2 shrink-0 rounded-full ${gateway.gateway === 'up' ? 'bg-success' : 'bg-destructive'}`}
          aria-label={gateway.gateway === 'up' ? 'Gateway up' : 'Gateway down'}
        />
      ) : null}
    </div>
  );
}
