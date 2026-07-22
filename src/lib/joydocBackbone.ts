/**
 * Joydoc Backbone
 *
 * The task view is a projection — it never owns field definitions or values.
 * All reads/writes go through FieldBinding pointers into the Joydoc document.
 *
 * Storage patterns in Joydoc:
 * 1. Scalar fields     → field.value on non-repeat pages (job info, sign-off)
 * 2. Collection rows   → collection.value[rowIndex][columnId] (components)
 * 3. Repeat-scoped     → page._repeatField collection row matched by asset_id
 *                        (system inspections — one row per dispatched system)
 */

import type { CollectionRow, Joydoc, JoydocField, JoydocTableColumn, ParsedJoydoc } from '../types/joydoc';
import { detectFields, getRepeatField } from './joydocParser';
import { cloneJoydoc } from './joydocState';

export type FieldBinding =
  | {
      kind: 'scalar';
      fieldId: string;
    }
  | {
      kind: 'collection_cell';
      collectionId: string;
      rowIndex: number;
      columnId: string;
    }
  | {
      kind: 'repeat_row';
      repeatCollectionId: string;
      assetId: number;
      rowIndex: number;
      columnId: string;
      /** Original page field — used for rendering metadata (title, options, type) */
      fieldId: string;
    };

export interface ResolvedField {
  binding: FieldBinding;
  /** Field metadata used for rendering (type, title, options) */
  renderField: JoydocField;
  value: unknown;
}

export function findCollectionByIdentifier(
  doc: Joydoc,
  identifier: string,
): JoydocField | undefined {
  return detectFields(doc).find(
    (field) => field.type === 'collection' && field.identifier === identifier,
  );
}

export function findCollectionRowIndexByAssetId(
  collection: JoydocField,
  assetId: number,
): number {
  const rows = Array.isArray(collection.value) ? (collection.value as CollectionRow[]) : [];
  return rows.findIndex((row) => row.asset_id === assetId);
}

export function findColumnForField(
  columns: JoydocTableColumn[],
  field: JoydocField,
): JoydocTableColumn | undefined {
  if (!field.identifier) {
    return undefined;
  }

  return columns.find(
    (column) =>
      column.identifier === field.identifier ||
      column._id === field._id ||
      column.title === field.title,
  );
}

/**
 * Build bindings for fields on a repeat page scoped to one system asset.
 * Prefers the collection row keyed by page._repeatField + asset_id.
 * Falls back to scalar field.value when no matching collection column exists.
 */
export function buildRepeatPageBindings(
  doc: Joydoc,
  page: ParsedJoydoc['pages'][number],
  assetId: number,
  fieldIds: string[],
): FieldBinding[] {
  const repeatField = page.repeatField;
  if (!repeatField) {
    return fieldIds.map((fieldId) => ({ kind: 'scalar', fieldId }));
  }

  const collection = findCollectionByIdentifier(doc, repeatField);
  if (!collection) {
    console.log('[joydoc-backbone] repeat collection missing, using scalar fallback', {
      repeatField,
      assetId,
    });
    return fieldIds.map((fieldId) => ({ kind: 'scalar', fieldId }));
  }

  const rowIndex = findCollectionRowIndexByAssetId(collection, assetId);
  if (rowIndex < 0) {
    console.log('[joydoc-backbone] no collection row for asset, using scalar fallback', {
      repeatField,
      assetId,
    });
    return fieldIds.map((fieldId) => ({ kind: 'scalar', fieldId }));
  }

  const schemaKey = Object.keys(collection.schema ?? {})[0];
  const columns = collection.schema?.[schemaKey ?? '']?.tableColumns ?? [];
  const bindings: FieldBinding[] = [];

  for (const fieldId of fieldIds) {
    const field = detectFields(doc).find((item) => item._id === fieldId);
    if (!field) {
      continue;
    }

    const column = findColumnForField(columns, field);
    if (column) {
      bindings.push({
        kind: 'repeat_row',
        repeatCollectionId: collection._id,
        assetId,
        rowIndex,
        columnId: column._id,
        fieldId,
      });
    } else {
      bindings.push({ kind: 'scalar', fieldId });
    }
  }

  console.log('[joydoc-backbone] repeat page bindings', {
    repeatField,
    assetId,
    rowIndex,
    boundToRow: bindings.filter((item) => item.kind === 'repeat_row').length,
    scalarFallback: bindings.filter((item) => item.kind === 'scalar').length,
  });

  return bindings;
}

export function resolveBinding(doc: Joydoc, binding: FieldBinding): ResolvedField | null {
  const fields = detectFields(doc);

  switch (binding.kind) {
    case 'scalar': {
      const field = fields.find((item) => item._id === binding.fieldId);
      if (!field) {
        return null;
      }
      return { binding, renderField: field, value: field.value };
    }

    case 'collection_cell': {
      const collection = fields.find((item) => item._id === binding.collectionId);
      if (!collection) {
        return null;
      }
      const rows = Array.isArray(collection.value) ? (collection.value as CollectionRow[]) : [];
      const row = rows[binding.rowIndex];
      const schemaKey = Object.keys(collection.schema ?? {})[0];
      const column = collection.schema?.[schemaKey ?? '']?.tableColumns?.find(
        (item) => item._id === binding.columnId,
      );
      if (!column) {
        return null;
      }
      const renderField: JoydocField = {
        _id: column._id,
        file: collection.file,
        type: column.type,
        identifier: column.identifier,
        title: column.title,
        options: column.options,
      };
      return { binding, renderField, value: row?.[binding.columnId] };
    }

    case 'repeat_row': {
      const collection = fields.find((item) => item._id === binding.repeatCollectionId);
      const pageField = fields.find((item) => item._id === binding.fieldId);
      if (!collection || !pageField) {
        return null;
      }
      const rows = Array.isArray(collection.value) ? (collection.value as CollectionRow[]) : [];
      const row = rows[binding.rowIndex];
      // Render using page field metadata (title/options) but value from collection row
      return {
        binding,
        renderField: pageField,
        value: row?.[binding.columnId] ?? pageField.value,
      };
    }

    default: {
      const exhaustive: never = binding;
      return exhaustive;
    }
  }
}

export function updateBinding(doc: Joydoc, binding: FieldBinding, value: unknown): Joydoc {
  const next = cloneJoydoc(doc);
  const fields = detectFields(next);

  switch (binding.kind) {
    case 'scalar': {
      const field = fields.find((item) => item._id === binding.fieldId);
      if (field) {
        field.value = value;
        console.log('[joydoc-backbone] scalar update', { fieldId: binding.fieldId, value });
      }
      return next;
    }

    case 'collection_cell':
    case 'repeat_row': {
      const collectionId =
        binding.kind === 'collection_cell' ? binding.collectionId : binding.repeatCollectionId;
      const collection = fields.find((item) => item._id === collectionId);
      if (!collection) {
        return doc;
      }
      const rows = Array.isArray(collection.value) ? [...(collection.value as CollectionRow[])] : [];
      if (!rows[binding.rowIndex]) {
        return doc;
      }
      rows[binding.rowIndex] = { ...rows[binding.rowIndex], [binding.columnId]: value };
      collection.value = rows;

      // Keep scalar field in sync when repeat_row binding maps a page field to a column
      if (binding.kind === 'repeat_row') {
        const pageField = fields.find((item) => item._id === binding.fieldId);
        if (pageField) {
          pageField.value = value;
        }
      }

      console.log('[joydoc-backbone] collection row update', {
        collectionId,
        rowIndex: binding.rowIndex,
        columnId: binding.columnId,
        assetId: binding.kind === 'repeat_row' ? binding.assetId : undefined,
        value,
      });
      return next;
    }

    default: {
      const exhaustive: never = binding;
      return exhaustive;
    }
  }
}

export function bindingIsComplete(resolved: ResolvedField): boolean {
  const { renderField, value } = resolved;
  if (value == null) {
    return false;
  }
  switch (renderField.type) {
    case 'checkbox':
      return value === true;
    case 'multiSelect':
      return Array.isArray(value) && value.length > 0;
    default:
      return String(value).trim().length > 0;
  }
}

export function pageRepeatField(doc: Joydoc, pageId: string): string | undefined {
  const page = doc.files[0]?.pages.find((item) => item._id === pageId);
  return page ? getRepeatField(page) : undefined;
}
