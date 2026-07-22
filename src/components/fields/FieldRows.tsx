import { useMemo, useState } from 'react';
import type { JoydocField, JoydocOption } from '../../types/joydoc';
import { fieldLabel } from '../../lib/joydocParser';
import { optionLabel, optionLabels } from '../../lib/joydocOptions';
import { IOSListRow } from '../ios/IOSChrome';

interface BaseFieldProps {
  field: JoydocField;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
}

export function TextFieldRow({ field, value, onChange, disabled }: BaseFieldProps) {
  return (
    <IOSListRow label={fieldLabel(field)}>
      <input
        className="ios-input"
        type={field.type === 'number' ? 'number' : field.type === 'email' ? 'email' : 'text'}
        value={String(value ?? '')}
        placeholder="Required"
        disabled={disabled}
        onChange={(event) => onChange(field.type === 'number' ? Number(event.target.value) : event.target.value)}
      />
    </IOSListRow>
  );
}

export function TextAreaFieldRow({ field, value, onChange, disabled }: BaseFieldProps) {
  return (
    <div className="ios-list-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
      <div className="ios-row-label" style={{ marginBottom: 8 }}>
        {fieldLabel(field)}
      </div>
      <textarea
        className="ios-textarea"
        value={String(value ?? '')}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export function CheckboxFieldRow({ field, value, onChange, disabled }: BaseFieldProps) {
  const checked = Boolean(value);

  return (
    <IOSListRow label={fieldLabel(field)}>
      <label className="ios-toggle">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="ios-toggle-slider" />
      </label>
    </IOSListRow>
  );
}

interface OptionSheetProps {
  open: boolean;
  title: string;
  options: JoydocOption[];
  selected?: string;
  onSelect: (option: JoydocOption) => void;
  onClose: () => void;
}

function optionIsSelected(selected: string, option: JoydocOption): boolean {
  return selected === option._id || selected === option.value;
}

function OptionSheet({ open, title, options, selected, onSelect, onClose }: OptionSheetProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="ios-sheet-backdrop" onClick={onClose}>
      <div className="ios-sheet" onClick={(event) => event.stopPropagation()}>
        <div className="ios-section-header" style={{ textAlign: 'center', paddingTop: 16 }}>
          {title}
        </div>
        {options.map((option) => (
          <button
            key={option._id}
            type="button"
            className={`ios-sheet-option${optionIsSelected(selected ?? '', option) ? ' ios-sheet-option--selected' : ''}`}
            onClick={() => {
              onSelect(option);
              onClose();
            }}
          >
            {option.value}
          </button>
        ))}
      </div>
    </div>
  );
}

export function DropdownFieldRow({ field, value, onChange, disabled }: BaseFieldProps) {
  const [open, setOpen] = useState(false);
  const options = field.options ?? [];
  const selectedId = String(value ?? '');
  const displayValue = optionLabel(field, selectedId);

  return (
    <>
      <IOSListRow
        label={fieldLabel(field)}
        value={displayValue || 'Select'}
        chevron
        onClick={disabled ? undefined : () => setOpen(true)}
      />
      <OptionSheet
        open={open}
        title={fieldLabel(field)}
        options={options}
        selected={selectedId}
        onSelect={(option) => onChange(option._id)}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

export function MultiSelectFieldRow({ field, value, onChange, disabled }: BaseFieldProps) {
  const [open, setOpen] = useState(false);
  const options = field.options ?? [];
  const selectedValues = Array.isArray(value) ? (value as string[]) : [];

  const summary = useMemo(() => {
    const labels = optionLabels(field, selectedValues);
    return labels || 'Select';
  }, [field, selectedValues]);

  return (
    <>
      <IOSListRow
        label={fieldLabel(field)}
        value={summary}
        chevron
        onClick={disabled ? undefined : () => setOpen(true)}
      />
      {open ? (
        <div className="ios-sheet-backdrop" onClick={() => setOpen(false)}>
          <div className="ios-sheet" onClick={(event) => event.stopPropagation()}>
            <div className="ios-section-header" style={{ textAlign: 'center', paddingTop: 16 }}>
              {fieldLabel(field)}
            </div>
            {options.map((option) => {
              const checked = selectedValues.some((item) => optionIsSelected(item, option));
              return (
                <button
                  key={option._id}
                  type="button"
                  className={`ios-sheet-option${checked ? ' ios-sheet-option--selected' : ''}`}
                  onClick={() => {
                    const next = checked
                      ? selectedValues.filter((item) => !optionIsSelected(item, option))
                      : [...selectedValues.filter((item) => !optionIsSelected(item, option)), option._id];
                    onChange(next);
                  }}
                >
                  {checked ? '✓ ' : ''}
                  {option.value}
                </button>
              );
            })}
            <button type="button" className="ios-sheet-option" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function DateFieldRow({ field, value, onChange, disabled }: BaseFieldProps) {
  const dateValue = typeof value === 'string' && value ? value.slice(0, 10) : '';

  return (
    <IOSListRow label={fieldLabel(field)}>
      <input
        className="ios-input"
        type="date"
        value={dateValue}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </IOSListRow>
  );
}

export function BlockFieldRow({ field }: { field: JoydocField }) {
  return (
    <div className="ios-list-row">
      <div className="ios-block-text">{field.title ?? field.identifier ?? 'Section'}</div>
    </div>
  );
}

export function SignatureFieldRow({ field, value, onChange, disabled }: BaseFieldProps) {
  return (
    <div className="ios-list-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
      <div className="ios-row-label" style={{ marginBottom: 8 }}>
        {fieldLabel(field)}
      </div>
      <textarea
        className="ios-textarea"
        style={{ minHeight: 120, fontFamily: 'cursive' }}
        value={String(value ?? '')}
        placeholder="Sign here (text placeholder for experiment)"
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
