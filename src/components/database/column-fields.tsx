import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { COLUMN_TYPES } from './column-types';
import type { ColumnType, Engine, NewColumn } from './database-types';

export function ColumnFields({
  engine,
  value,
  onChange,
  showPrimaryKey = true,
}: {
  engine: Engine;
  value: NewColumn;
  onChange: (next: NewColumn) => void;
  showPrimaryKey?: boolean;
}) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-1">
        <Label>Name</Label>
        <Input
          value={value.name}
          onChange={(event) => onChange({ ...value, name: event.target.value })}
          className="font-mono text-xs"
          placeholder="column_name"
        />
      </div>
      <div className="grid gap-1">
        <Label>Type</Label>
        <Select
          value={value.type}
          onValueChange={(next) => next && onChange({ ...value, type: next as ColumnType })}
        >
          <SelectTrigger className="h-8">
            <SelectValue placeholder={value.type} />
          </SelectTrigger>
          <SelectContent>
            {COLUMN_TYPES[engine].map((type) => (
              <SelectItem key={type} value={type}>
                {type}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1">
        <Label>Default (SQL expression, optional)</Label>
        <Input
          value={value.default}
          onChange={(event) => onChange({ ...value, default: event.target.value })}
          className="font-mono text-xs"
          placeholder="now()"
        />
      </div>
      <div className="flex gap-4">
        <span className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={value.nullable}
            onCheckedChange={(checked) => onChange({ ...value, nullable: checked === true })}
          />
          Nullable
        </span>
        {showPrimaryKey ? (
          <span className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={value.primaryKey}
              onCheckedChange={(checked) => onChange({ ...value, primaryKey: checked === true })}
            />
            Primary key
          </span>
        ) : null}
      </div>
    </div>
  );
}
