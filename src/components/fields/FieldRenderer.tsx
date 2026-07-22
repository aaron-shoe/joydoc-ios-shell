import type { CollectionRow, JoydocField } from '../../types/joydoc';
import { fieldLabel, humanizeIdentifier } from '../../lib/joydocParser';
import { IOSButton, IOSGroupedList, IOSListRow, IOSSection } from '../ios/IOSChrome';
import {
  BlockFieldRow,
  CheckboxFieldRow,
  DateFieldRow,
  DropdownFieldRow,
  MultiSelectFieldRow,
  SignatureFieldRow,
  TextAreaFieldRow,
  TextFieldRow,
} from './FieldRows';

interface CollectionSectionProps {
  field: JoydocField;
  onCellChange: (rowIndex: number, columnId: string, value: unknown) => void;
  onAddRow: () => void;
  onRemoveRow: (rowIndex: number) => void;
}

export function CollectionSection({
  field,
  onCellChange,
  onAddRow,
  onRemoveRow,
}: CollectionSectionProps) {
  const rows = Array.isArray(field.value) ? (field.value as CollectionRow[]) : [];
  const schemaKey = Object.keys(field.schema ?? {})[0];
  const schema = schemaKey ? field.schema?.[schemaKey] : undefined;
  const columns = schema?.tableColumns ?? [];

  return (
    <IOSSection title={fieldLabel(field)}>
      {rows.length === 0 ? (
        <div className="ios-empty-state">No items yet</div>
      ) : (
        rows.map((row, rowIndex) => (
          <IOSSection
            key={row._id ?? `row-${rowIndex}`}
            title={`Item ${rowIndex + 1}`}
          >
            <IOSGroupedList>
              {columns.map((column) => (
                <CollectionCell
                  key={column._id}
                  column={column}
                  value={row[column._id]}
                  onChange={(value) => onCellChange(rowIndex, column._id, value)}
                />
              ))}
              <IOSListRow label="Remove item">
                <IOSButton
                  label="Delete"
                  variant="destructive"
                  onClick={() => onRemoveRow(rowIndex)}
                />
              </IOSListRow>
            </IOSGroupedList>
          </IOSSection>
        ))
      )}

      <div className="ios-toolbar">
        <IOSButton label="Add Item" onClick={onAddRow} />
      </div>
    </IOSSection>
  );
}

interface CollectionCellProps {
  column: {
    _id: string;
    identifier?: string;
    type: JoydocField['type'];
    title?: string;
    options?: Array<{ _id: string; value: string }>;
  };
  value: unknown;
  onChange: (value: unknown) => void;
}

function CollectionCell({ column, value, onChange }: CollectionCellProps) {
  const pseudoField: JoydocField = {
    _id: column._id,
    file: 'collection',
    type: column.type,
    identifier: column.identifier,
    title: column.title ?? (column.identifier ? humanizeIdentifier(column.identifier) : 'Field'),
    options: column.options,
  };

  switch (column.type) {
    case 'textarea':
      return <TextAreaFieldRow field={pseudoField} value={value} onChange={onChange} />;
    case 'checkbox':
      return <CheckboxFieldRow field={pseudoField} value={value} onChange={onChange} />;
    case 'dropdown':
      return <DropdownFieldRow field={pseudoField} value={value} onChange={onChange} />;
    case 'multiSelect':
      return <MultiSelectFieldRow field={pseudoField} value={value} onChange={onChange} />;
    case 'date':
      return <DateFieldRow field={pseudoField} value={value} onChange={onChange} />;
    case 'signature':
      return <SignatureFieldRow field={pseudoField} value={value} onChange={onChange} />;
    case 'block':
      return <BlockFieldRow field={pseudoField} />;
    case 'number':
    case 'text':
    default:
      return <TextFieldRow field={pseudoField} value={value} onChange={onChange} />;
  }
}

interface FieldRendererProps {
  field: JoydocField;
  value: unknown;
  onChange: (value: unknown) => void;
  onCollectionCellChange?: (rowIndex: number, columnId: string, value: unknown) => void;
  onAddCollectionRow?: () => void;
  onRemoveCollectionRow?: (rowIndex: number) => void;
}

export function FieldRenderer({
  field,
  value,
  onChange,
  onCollectionCellChange,
  onAddCollectionRow,
  onRemoveCollectionRow,
}: FieldRendererProps) {
  if (field.type === 'collection') {
    return (
      <CollectionSection
        field={{ ...field, value }}
        onCellChange={(rowIndex, columnId, nextValue) =>
          onCollectionCellChange?.(rowIndex, columnId, nextValue)
        }
        onAddRow={() => onAddCollectionRow?.()}
        onRemoveRow={(rowIndex) => onRemoveCollectionRow?.(rowIndex)}
      />
    );
  }

  switch (field.type) {
    case 'textarea':
    case 'richText':
    case 'rte':
      return <TextAreaFieldRow field={field} value={value} onChange={onChange} />;
    case 'checkbox':
      return <CheckboxFieldRow field={field} value={value} onChange={onChange} />;
    case 'dropdown':
    case 'radio':
      return <DropdownFieldRow field={field} value={value} onChange={onChange} />;
    case 'multiSelect':
      return <MultiSelectFieldRow field={field} value={value} onChange={onChange} />;
    case 'date':
      return <DateFieldRow field={field} value={value} onChange={onChange} />;
    case 'signature':
      return <SignatureFieldRow field={field} value={value} onChange={onChange} />;
    case 'block':
    case 'display':
      return <BlockFieldRow field={field} />;
    case 'number':
    case 'email':
    case 'text':
      return <TextFieldRow field={field} value={value} onChange={onChange} />;
    default:
      return (
        <IOSListRow
          label={fieldLabel(field)}
          value={`Unsupported: ${field.type}`}
        />
      );
  }
}
