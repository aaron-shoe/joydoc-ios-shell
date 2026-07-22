import type { JoydocField } from '../types/joydoc';
import { detectFields } from '../lib/joydocParser';
import type { ParsedJoydoc } from '../types/joydoc';
import { FieldRenderer } from './fields/FieldRenderer';
import { IOSGroupedList, IOSSection } from './ios/IOSChrome';

const SETUP_FIELD_IDENTIFIERS = new Set([
  'main_frequency_select',
  'other_frequency_select',
  'main_system_select',
  'additional_system_select',
  'select_frequencies',
  'additional_systems',
]);

export function detectSetupFields(doc: ParsedJoydoc['doc']): JoydocField[] {
  return detectFields(doc).filter(
    (field) =>
      field.identifier &&
      SETUP_FIELD_IDENTIFIERS.has(field.identifier) &&
      (field.type === 'dropdown' || field.type === 'multiSelect' || field.type === 'radio'),
  );
}

interface FormSetupPanelProps {
  parsed: ParsedJoydoc;
  onFieldChange: (fieldId: string, value: unknown) => void;
}

export function FormSetupPanel({ parsed, onFieldChange }: FormSetupPanelProps) {
  const setupFields = detectSetupFields(parsed.doc);

  if (!setupFields.length) {
    return null;
  }

  return (
    <IOSSection title="Inspection setup">
      <IOSGroupedList>
        {setupFields.map((field) => (
          <FieldRenderer
            key={field._id}
            field={field}
            value={field.value}
            onChange={(value) => onFieldChange(field._id, value)}
          />
        ))}
      </IOSGroupedList>
      <div className="ios-footer-note" style={{ padding: '8px 16px 0' }}>
        Frequency and system selections control which pages appear — same logic as NFPA 25 / 72 Joydocs.
      </div>
    </IOSSection>
  );
}
