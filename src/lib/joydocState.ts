import type { CollectionRow, Joydoc, JoydocField } from '../types/joydoc';
import { detectFields } from './joydocParser';

export function cloneJoydoc(doc: Joydoc): Joydoc {
  return structuredClone(doc);
}

export function updateFieldValue(doc: Joydoc, fieldId: string, value: unknown): Joydoc {
  const next = cloneJoydoc(doc);
  const fields = detectFields(next);
  const field = fields.find((item) => item._id === fieldId);

  if (!field) {
    console.warn('[joydoc-ios-shell] field not found for update', { fieldId });
    return doc;
  }

  field.value = value;
  console.log('[joydoc-ios-shell] field updated', {
    fieldId,
    identifier: field.identifier,
    type: field.type,
    value,
  });

  return next;
}

export function updateCollectionCell(
  doc: Joydoc,
  collectionId: string,
  rowIndex: number,
  columnId: string,
  value: unknown,
): Joydoc {
  const next = cloneJoydoc(doc);
  const fields = detectFields(next);
  const collection = fields.find((item) => item._id === collectionId);

  if (!collection || collection.type !== 'collection') {
    console.warn('[joydoc-ios-shell] collection not found', { collectionId });
    return doc;
  }

  const rows = Array.isArray(collection.value) ? (collection.value as CollectionRow[]) : [];
  if (!rows[rowIndex]) {
    console.warn('[joydoc-ios-shell] collection row missing', { collectionId, rowIndex });
    return doc;
  }

  rows[rowIndex] = {
    ...rows[rowIndex],
    [columnId]: value,
  };
  collection.value = rows;

  console.log('[joydoc-ios-shell] collection cell updated', {
    collectionId,
    rowIndex,
    columnId,
    value,
  });

  return next;
}

export function addCollectionRow(
  doc: Joydoc,
  collectionId: string,
  rowMeta?: Partial<CollectionRow>,
): Joydoc {
  const next = cloneJoydoc(doc);
  const fields = detectFields(next);
  const collection = fields.find((item) => item._id === collectionId);

  if (!collection || collection.type !== 'collection') {
    return doc;
  }

  const schemaKey = Object.keys(collection.schema ?? {})[0];
  const schema = schemaKey ? collection.schema?.[schemaKey] : undefined;
  const row: CollectionRow = { _id: crypto.randomUUID(), ...rowMeta };

  for (const column of schema?.tableColumns ?? []) {
    row[column._id] = defaultValueForColumn(column.type);
  }

  const rows = Array.isArray(collection.value) ? [...(collection.value as CollectionRow[])] : [];
  rows.push(row);
  collection.value = rows;

  console.log('[joydoc-ios-shell] collection row added', {
    collectionId,
    rowCount: rows.length,
  });

  return next;
}

export function removeCollectionRow(doc: Joydoc, collectionId: string, rowIndex: number): Joydoc {
  const next = cloneJoydoc(doc);
  const fields = detectFields(next);
  const collection = fields.find((item) => item._id === collectionId);

  if (!collection || collection.type !== 'collection') {
    return doc;
  }

  const rows = Array.isArray(collection.value) ? [...(collection.value as CollectionRow[])] : [];
  rows.splice(rowIndex, 1);
  collection.value = rows;

  console.log('[joydoc-ios-shell] collection row removed', {
    collectionId,
    rowIndex,
    rowCount: rows.length,
  });

  return next;
}

function defaultValueForColumn(type: JoydocField['type']): unknown {
  switch (type) {
    case 'checkbox':
      return false;
    case 'multiSelect':
      return [];
    case 'number':
      return null;
    default:
      return '';
  }
}

export function exportJoydocJson(doc: Joydoc): string {
  return JSON.stringify(doc, null, 2);
}

export function downloadJoydoc(doc: Joydoc, filename?: string): void {
  const blob = new Blob([exportJoydocJson(doc)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename ?? `${doc.name.replace(/\s+/g, '-').toLowerCase()}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
