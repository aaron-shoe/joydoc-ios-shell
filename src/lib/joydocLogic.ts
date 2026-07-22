/**
 * Evaluates Joydoc conditional logic using @joyfill/conditional-logic —
 * the same library the Joyfill SDK uses for show/hide on pages, fields, and columns.
 */

import { applyLogic } from '@joyfill/conditional-logic';
import type {
  CollectionRow,
  Joydoc,
  JoydocField,
  JoydocLogic,
  JoydocTableColumn,
  LogicVisibilityState,
} from '../types/joydoc';
import { normalizeOptionId, normalizeOptionIds } from './joydocOptions';
import { detectFields } from './joydocParser';

interface LogicItem {
  _id: string;
  hidden?: boolean;
  logic?: JoydocLogic;
  kind: 'page' | 'field' | 'column' | 'schema';
  collectionId?: string;
  schemaKey?: string;
}

interface LogicFieldSnapshot {
  _id: string;
  type: string;
  value: unknown;
}

export function evaluateJoydocVisibility(doc: Joydoc): LogicVisibilityState {
  const fields = detectFields(doc);
  const logicFields = buildLogicFieldSnapshots(fields);
  const items = collectLogicItems(doc, fields);

  const evaluated =
    items.length > 1 ? applyLogic(items, logicFields, '_id') : items.map((item) => ({ ...item, hidden: false }));

  const hiddenPageIds = new Set<string>();
  const hiddenFieldIds = new Set<string>();
  const hiddenCollectionIds = new Set<string>();
  const hiddenSchemaKeys = new Map<string, Set<string>>();
  const hiddenColumnIds = new Set<string>();

  for (const item of evaluated) {
    if (item.hidden) {
      switch (item.kind) {
        case 'page':
          hiddenPageIds.add(item._id);
          break;
        case 'field':
          hiddenFieldIds.add(item._id);
          if (fields.find((field) => field._id === item._id)?.type === 'collection') {
            hiddenCollectionIds.add(item._id);
          }
          break;
        case 'schema':
          if (item.collectionId && item.schemaKey) {
            const keys = hiddenSchemaKeys.get(item.collectionId) ?? new Set<string>();
            keys.add(item.schemaKey);
            hiddenSchemaKeys.set(item.collectionId, keys);
          }
          break;
        case 'column':
          hiddenColumnIds.add(item._id);
          break;
        default:
          break;
      }
    }
  }

  console.log('[joydoc-logic] visibility evaluated', {
    pages: hiddenPageIds.size,
    fields: hiddenFieldIds.size,
    collections: hiddenCollectionIds.size,
    columns: hiddenColumnIds.size,
  });

  return {
    hiddenPageIds,
    hiddenFieldIds,
    hiddenCollectionIds,
    hiddenSchemaKeys,
    hiddenColumnIds,
    isPageVisible: (pageId) => !hiddenPageIds.has(pageId),
    isFieldVisible: (fieldId) => !hiddenFieldIds.has(fieldId),
    isCollectionVisible: (collectionId) => !hiddenCollectionIds.has(collectionId),
    isColumnVisible: (collectionId, columnId, row) => {
      if (hiddenCollectionIds.has(collectionId)) {
        return false;
      }

      const column = findColumn(fields, collectionId, columnId);
      if (!column) {
        return true;
      }

      if (column.logic && row) {
        return !evaluateRowColumnLogic(row, column, fields, collectionId).hidden;
      }

      return !(column.hidden ?? false) && !hiddenColumnIds.has(columnId);
    },
  };
}

function buildLogicFieldSnapshots(fields: JoydocField[]): LogicFieldSnapshot[] {
  const snapshots: LogicFieldSnapshot[] = [];

  for (const field of fields) {
    const logicValue = coerceLogicValue(field, field.value);
    snapshots.push({
      _id: field._id,
      type: field.type,
      value: logicValue,
    });
    if (field.identifier && field.identifier !== field._id) {
      snapshots.push({
        _id: field.identifier,
        type: field.type,
        value: logicValue,
      });
    }
  }

  return snapshots;
}

function collectLogicItems(doc: Joydoc, fields: JoydocField[]): LogicItem[] {
  const items: LogicItem[] = [];
  const fieldById = new Map(fields.map((field) => [field._id, field]));
  const fieldByIdentifier = new Map(
    fields.filter((field) => field.identifier).map((field) => [field.identifier!, field]),
  );

  for (const page of doc.files[0]?.pages ?? []) {
    items.push({
      _id: page._id,
      hidden: page.hidden ?? false,
      logic: normalizeLogic(page.logic, fieldById, fieldByIdentifier),
      kind: 'page',
    });
  }

  for (const field of fields) {
    items.push({
      _id: field._id,
      hidden: field.hidden ?? false,
      logic: normalizeLogic(field.logic, fieldById, fieldByIdentifier),
      kind: 'field',
    });

    if (field.type !== 'collection' || !field.schema) {
      continue;
    }

    for (const [schemaKey, schemaDef] of Object.entries(field.schema)) {
      if (schemaDef.logic) {
        items.push({
          _id: `${field._id}:${schemaKey}`,
          hidden: schemaDef.hidden ?? false,
          logic: normalizeLogic(schemaDef.logic, fieldById, fieldByIdentifier),
          kind: 'schema',
          collectionId: field._id,
          schemaKey,
        });
      }

      for (const column of schemaDef.tableColumns ?? []) {
        // Column logic is evaluated per collection row (see isColumnVisible)
        if (!column.logic) {
          items.push({
            _id: column._id,
            hidden: column.hidden ?? false,
            kind: 'column',
            collectionId: field._id,
          });
        }
      }
    }
  }

  return items;
}

function normalizeLogic(
  logic: JoydocLogic | undefined,
  fieldById: Map<string, JoydocField>,
  fieldByIdentifier: Map<string, JoydocField>,
): JoydocLogic | undefined {
  if (!logic?.conditions?.length) {
    return undefined;
  }

  return {
    ...logic,
    conditions: logic.conditions.map((condition) => {
      const fieldRef = resolveConditionFieldRef(condition.field, fieldById, fieldByIdentifier);
      const targetField = fieldById.get(fieldRef) ?? fieldByIdentifier.get(condition.field);
      return {
        ...condition,
        field: fieldRef,
        value: normalizeConditionValue(targetField, condition.value),
      };
    }),
  };
}

function normalizeConditionValue(field: JoydocField | undefined, conditionValue: string | number | undefined): string {
  if (!field || conditionValue === undefined || conditionValue === null) {
    return String(conditionValue ?? '');
  }

  const text = String(conditionValue);

  if (field.type === 'multiSelect' || field.type === 'dropdown' || field.type === 'radio') {
    return normalizeOptionId(field, text);
  }

  return text;
}

function resolveConditionFieldRef(
  ref: string,
  fieldById: Map<string, JoydocField>,
  fieldByIdentifier: Map<string, JoydocField>,
): string {
  if (fieldById.has(ref)) {
    return ref;
  }
  const byIdentifier = fieldByIdentifier.get(ref);
  if (byIdentifier) {
    return byIdentifier._id;
  }
  return ref;
}

function findColumn(
  fields: JoydocField[],
  collectionId: string,
  columnId: string,
): JoydocTableColumn | undefined {
  const collection = fields.find((field) => field._id === collectionId);
  if (!collection?.schema) {
    return undefined;
  }

  for (const schemaDef of Object.values(collection.schema)) {
    const column = schemaDef.tableColumns?.find((item) => item._id === columnId);
    if (column) {
      return column;
    }
  }
  return undefined;
}

/**
 * Collection column logic often references sibling columns in the same row.
 * Build a row-scoped field snapshot and evaluate column show/hide for that row.
 */
function evaluateRowColumnLogic(
  row: CollectionRow,
  column: JoydocTableColumn,
  docFields: JoydocField[],
  collectionId: string,
): { hidden: boolean } {
  if (!column.logic) {
    return { hidden: column.hidden ?? false };
  }

  const collection = docFields.find((field) => field._id === collectionId);
  const columns = collection ? allColumns(collection) : [];
  const rowFields: LogicFieldSnapshot[] = columns.map((col) => {
    const pseudoField = { ...col, file: collectionId } as JoydocField;
    return {
      _id: col._id,
      type: col.type,
      value: coerceLogicValue(pseudoField, row[col._id]),
    };
  });

  for (const col of columns) {
    if (col.identifier && col.identifier !== col._id) {
      const pseudoField = { ...col, file: collectionId } as JoydocField;
      rowFields.push({
        _id: col.identifier,
        type: col.type,
        value: coerceLogicValue(pseudoField, row[col._id]),
      });
    }
  }

  // Include top-level form fields — page logic often gates on job-level selectors
  for (const field of docFields) {
    if (field.type !== 'collection') {
      const logicValue = coerceLogicValue(field, field.value);
      rowFields.push({ _id: field._id, type: field.type, value: logicValue });
      if (field.identifier) {
        rowFields.push({
          _id: field.identifier,
          type: field.type,
          value: logicValue,
        });
      }
    }
  }

  const fieldById = new Map(docFields.map((field) => [field._id, field]));
  const fieldByIdentifier = new Map(
    docFields.filter((field) => field.identifier).map((field) => [field.identifier!, field]),
  );

  const item = {
    _id: column._id,
    hidden: column.hidden ?? false,
    logic: normalizeLogic(column.logic, fieldById, fieldByIdentifier),
  };

  const [result] = applyLogic([item], rowFields, '_id');
  return { hidden: result.hidden ?? false };
}

function coerceLogicValue(field: Pick<JoydocField, 'type' | 'options'>, value: unknown): unknown {
  if (field.type === 'checkbox') {
    return value === true ? 'true' : value === false ? 'false' : value;
  }

  if (field.type === 'dropdown' || field.type === 'radio') {
    return normalizeOptionId(field as JoydocField, value);
  }

  if (field.type === 'multiSelect') {
    return normalizeOptionIds(field as JoydocField, value);
  }

  return value;
}

function allColumns(collection: JoydocField): JoydocTableColumn[] {
  const columns: JoydocTableColumn[] = [];
  for (const schemaDef of Object.values(collection.schema ?? {})) {
    columns.push(...(schemaDef.tableColumns ?? []));
  }
  return columns;
}

export function createEmptyVisibility(): LogicVisibilityState {
  const empty = new Set<string>();
  return {
    hiddenPageIds: empty,
    hiddenFieldIds: empty,
    hiddenCollectionIds: empty,
    hiddenSchemaKeys: new Map(),
    hiddenColumnIds: empty,
    isPageVisible: () => true,
    isFieldVisible: () => true,
    isCollectionVisible: () => true,
    isColumnVisible: () => true,
  };
}
