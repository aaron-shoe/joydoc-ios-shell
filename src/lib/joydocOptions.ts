import type { JoydocField, JoydocOption } from '../types/joydoc';

export function findOption(field: JoydocField | undefined, ref: string): JoydocOption | undefined {
  return field?.options?.find((option) => option._id === ref || option.value === ref);
}

export function optionLabel(field: JoydocField | undefined, ref: unknown): string {
  if (ref === null || ref === undefined || ref === '') {
    return '';
  }

  const match = findOption(field, String(ref));
  return match?.value ?? String(ref);
}

export function optionLabels(field: JoydocField | undefined, refs: unknown): string {
  if (!Array.isArray(refs)) {
    return optionLabel(field, refs);
  }

  if (!refs.length) {
    return '';
  }

  return refs.map((ref) => optionLabel(field, ref)).join(', ');
}

/** Joydoc stores dropdown/radio values as option _id strings. */
export function normalizeOptionId(field: JoydocField | undefined, ref: unknown): string {
  if (ref === null || ref === undefined || ref === '') {
    return '';
  }

  const text = String(ref);
  const match = findOption(field, text);
  return match?._id ?? text;
}

/** Joydoc stores multiSelect values as arrays of option _id strings. */
export function normalizeOptionIds(field: JoydocField | undefined, refs: unknown): string[] {
  if (!Array.isArray(refs)) {
    const single = normalizeOptionId(field, refs);
    return single ? [single] : [];
  }

  return refs
    .map((ref) => normalizeOptionId(field, ref))
    .filter((ref) => ref.length > 0);
}

export function isOptionFieldType(type: JoydocField['type']): boolean {
  return type === 'dropdown' || type === 'radio' || type === 'multiSelect';
}
