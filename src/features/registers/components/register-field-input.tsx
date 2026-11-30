'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { FieldDefinition } from '@/lib/registers/fields';

const selectClass = 'border-input bg-background h-9 w-full rounded-md border px-3 text-sm';

const INPUT_TYPES: Partial<Record<FieldDefinition['type'], string>> = {
  number: 'number',
  money: 'number',
  date: 'date',
  datetime: 'datetime-local',
  phone: 'tel',
  email: 'email'
};

/** Champ de saisie d'une fiche, selon le type défini dans le registre. */
export function RegisterFieldInput({
  field,
  value,
  error,
  currencySymbol,
  onChange
}: {
  field: FieldDefinition;
  value: unknown;
  error?: string;
  currencySymbol?: string;
  onChange: (value: unknown) => void;
}) {
  const id = `field-${field.key}`;
  const text = value === undefined || value === null ? '' : String(value);
  const unit = field.type === 'money' ? currencySymbol : field.unit;
  return (
    <div className='space-y-1.5'>
      {field.type === 'boolean' ? (
        <label htmlFor={id} className='flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium'>
          <input id={id} type='checkbox' className='accent-primary size-4' checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          {field.label}
        </label>
      ) : (
        <>
          <Label htmlFor={id}>
            {field.label}
            {field.required ? <span className='text-destructive'> *</span> : null}
            {unit ? <span className='text-muted-foreground font-normal'> ({unit})</span> : null}
          </Label>
          {field.type === 'textarea' ? (
            <Textarea id={id} value={text} rows={3} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} />
          ) : field.type === 'select' ? (
            <select id={id} className={selectClass} value={text} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)}>
              <option value=''>—</option>
              {(field.options ?? []).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          ) : (
            <Input
              id={id}
              type={INPUT_TYPES[field.type] ?? 'text'}
              inputMode={field.type === 'money' || field.type === 'number' ? 'decimal' : undefined}
              step={field.type === 'money' || field.type === 'number' ? 'any' : undefined}
              value={field.type === 'datetime' ? text.slice(0, 16) : text}
              onChange={(e) => onChange(e.target.value)}
              aria-invalid={Boolean(error)}
            />
          )}
        </>
      )}
      {field.help ? <p className='text-muted-foreground text-xs'>{field.help}</p> : null}
      {error ? <p className='text-destructive text-xs'>{error}</p> : null}
    </div>
  );
}
