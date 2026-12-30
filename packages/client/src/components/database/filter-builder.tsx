import {
  ROW_FILTER_OPERATORS,
  type RowFilterCondition,
  type RowFilterOperator,
} from '@dockflow/lib/panel-ux/row-filter-condition';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import i18n from '@/i18n';

const OPERATOR_LABEL_KEYS: Record<RowFilterOperator, string> = {
  contains: 'panelUx.filterOpContains',
  equals: 'panelUx.filterOpEquals',
  'not-equals': 'panelUx.filterOpNotEquals',
  'starts-with': 'panelUx.filterOpStartsWith',
  'greater-than': 'panelUx.filterOpGreaterThan',
  'less-than': 'panelUx.filterOpLessThan',
  'is-null': 'panelUx.filterOpIsNull',
  'is-not-null': 'panelUx.filterOpIsNotNull',
};

/**
 * Stable React identities for editable rows whose data model carries no
 * id (the value round-trips through a serialized string / parent state).
 * Ids are kept in step with add/remove/move by the handlers below, and
 * length-adjusted during render when the list changes externally, so a
 * row's inputs keep focus and state while its content is edited.
 */
function useStableRowIds(count: number) {
  const [ids, setIds] = useState<string[]>(() =>
    Array.from({ length: count }, () => crypto.randomUUID()),
  );
  if (ids.length !== count) {
    setIds(
      ids.length < count
        ? [...ids, ...Array.from({ length: count - ids.length }, () => crypto.randomUUID())]
        : ids.slice(0, count),
    );
  }
  return [ids, setIds] as const;
}

function needsValue(operator: RowFilterOperator): boolean {
  return operator !== 'is-null' && operator !== 'is-not-null';
}

/**
 * Structured grid filters plus a raw WHERE fragment. Draft state
 * lives in the parent; nothing queries until Apply, so half-typed
 * conditions never hit the database.
 */
export function FilterBuilder({
  columns,
  conditions,
  rawWhere,
  onConditionsChange,
  onRawWhereChange,
  onApply,
  onClearAll,
}: {
  columns: readonly string[];
  conditions: readonly RowFilterCondition[];
  rawWhere: string;
  onConditionsChange: (conditions: RowFilterCondition[]) => void;
  onRawWhereChange: (rawWhere: string) => void;
  onApply: () => void;
  onClearAll: () => void;
}) {
  const [conditionIds, setConditionIds] = useStableRowIds(conditions.length);
  const update = (index: number, patch: Partial<RowFilterCondition>) => {
    onConditionsChange(
      conditions.map((condition, at) => (at === index ? { ...condition, ...patch } : condition)),
    );
  };

  return (
    <div className="flex flex-col gap-2 border-b border-border px-2 pb-2">
      {conditions.map((condition, index) => (
        <div key={conditionIds[index]} className="flex flex-wrap items-center gap-2">
          <Select
            value={condition.column}
            onValueChange={(value) => value && update(index, { column: value })}
          >
            <SelectTrigger className="h-8 w-44" aria-label={i18n.t('panelUx.filterBuilder')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {columns.map((column) => (
                <SelectItem key={column} value={column}>
                  {column}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={condition.operator}
            onValueChange={(value) =>
              value && update(index, { operator: value as RowFilterOperator })
            }
          >
            <SelectTrigger className="h-8 w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROW_FILTER_OPERATORS.map((operator) => (
                <SelectItem key={operator} value={operator}>
                  {i18n.t(OPERATOR_LABEL_KEYS[operator])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {needsValue(condition.operator) ? (
            <Input
              value={condition.value ?? ''}
              onChange={(event) => update(index, { value: event.target.value })}
              onKeyDown={(event) => event.key === 'Enter' && onApply()}
              placeholder={i18n.t('panelUx.filterValue')}
              aria-label={i18n.t('panelUx.filterValue')}
              className="h-8 w-48"
            />
          ) : null}
          <Button
            size="icon"
            variant="ghost"
            className="size-8"
            aria-label={i18n.t('panelUx.filterRemoveCondition')}
            onClick={() => {
              setConditionIds(conditionIds.filter((_, at) => at !== index));
              onConditionsChange(conditions.filter((_, at) => at !== index));
            }}
          >
            <X className="size-4" />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          {i18n.t('panelUx.filterRawWhere')}
        </span>
        <Input
          value={rawWhere}
          onChange={(event) => onRawWhereChange(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && onApply()}
          placeholder={i18n.t('panelUx.filterRawWherePlaceholder')}
          aria-label={i18n.t('panelUx.filterRawWhere')}
          className="h-8 w-80 font-mono text-xs"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          className="h-8"
          disabled={columns.length === 0}
          onClick={() => {
            setConditionIds([...conditionIds, crypto.randomUUID()]);
            onConditionsChange([
              ...conditions,
              { column: columns[0] ?? '', operator: 'contains', value: '' },
            ]);
          }}
        >
          <Plus className="size-4" />
          {i18n.t('panelUx.filterAddCondition')}
        </Button>
        <Button size="sm" className="h-8" onClick={onApply}>
          {i18n.t('panelUx.filterApply')}
        </Button>
        <Button size="sm" variant="ghost" className="h-8" onClick={onClearAll}>
          {i18n.t('panelUx.filterClearAll')}
        </Button>
      </div>
    </div>
  );
}
