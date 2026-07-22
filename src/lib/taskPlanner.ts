import type { AssetContext, AssetRecord } from '../types/assets';
import {
  assetTypeToCollectionIdentifier,
  collectionIdentifierToAssetType,
  createManualAsset,
  isParentAssetType,
  isSystemAssetType,
} from '../types/assets';
import type { CollectionRow, JoydocField, LogicVisibilityState, ParsedJoydoc } from '../types/joydoc';
import type {
  ComponentTaskGroup,
  InspectionTask,
  ParentTaskGroup,
  SystemTaskGroup,
  TaskPlan,
} from '../types/tasks';
import { enrichTaskPlanStatuses } from '../types/tasks';
import { buildRepeatPageBindings, type FieldBinding } from './joydocBackbone';
import { detectFields, fieldLabel, humanizeIdentifier, isDisplayOnlyField } from './joydocParser';

export function buildTaskPlan(parsed: ParsedJoydoc, assetContext: AssetContext): TaskPlan {
  const fields = detectFields(parsed.doc);
  const fieldMap = parsed.fieldMap;
  const { visibility } = parsed;

  const jobTasks = buildJobTasks(parsed, visibility);
  const parentAssets = assetContext.assets.filter((asset) => isParentAssetType(asset.type));
  const systemAssets = assetContext.assets.filter((asset) => isSystemAssetType(asset.type));

  const parentGroups: ParentTaskGroup[] = parentAssets.length
    ? parentAssets.map((parent) =>
        buildParentGroup(parsed, fields, parent, systemAssets, assetContext, visibility),
      )
    : [buildFallbackParentGroup(parsed, fields, systemAssets, assetContext, visibility)];

  const plan: TaskPlan = {
    locationName: assetContext.locationName,
    progress: { complete: 0, total: 0, percent: 0 },
    jobTasks,
    parentGroups,
  };

  const enriched = enrichTaskPlanStatuses(plan, parsed.doc, fieldMap, visibility);
  console.log('[joydoc-ios-shell] task plan built', {
    jobTasks: enriched.jobTasks.length,
    parentGroups: enriched.parentGroups.length,
    progress: enriched.progress,
  });
  return enriched;
}

function buildJobTasks(parsed: ParsedJoydoc, visibility: LogicVisibilityState): InspectionTask[] {
  const tasks: InspectionTask[] = [];

  for (const page of parsed.pages) {
    if (page.repeatField) {
      continue;
    }

    const inputFields = page.fields.filter(
      ({ field }) => !isDisplayOnlyField(field) && field.type !== 'collection',
    );
    const collections = page.fields.filter(({ field }) => field.type === 'collection');

    if (inputFields.length) {
      tasks.push({
        id: `job-page-${page.page._id}`,
        scope: 'job',
        title: page.page.name,
        subtitle: `${inputFields.length} items`,
        status: 'pending',
        pageId: page.page._id,
        fieldRefs: inputFields.map(({ field }) => ({ fieldId: field._id })),
      });
    }

    for (const { field } of collections) {
      if (field.identifier?.startsWith('servicetrade_assets_')) {
        continue;
      }
      tasks.push(...buildComponentTasks(field, undefined, undefined, undefined, visibility));
    }
  }

  return tasks;
}

function buildParentGroup(
  parsed: ParsedJoydoc,
  fields: JoydocField[],
  parent: AssetRecord,
  systemAssets: AssetRecord[],
  _assetContext: AssetContext,
  visibility: LogicVisibilityState,
): ParentTaskGroup {
  const childSystems = systemAssets.filter((asset) => asset.parent_id === parent.asset_id);
  const repeatPages = parsed.pages.filter((page) => page.repeatField);

  const systemGroups: SystemTaskGroup[] = [];

  for (const systemAsset of childSystems) {
    const repeatField = assetTypeToCollectionIdentifier(systemAsset.type);
    const page = repeatPages.find((item) => item.repeatField === repeatField)
      ?? repeatPages.find((item) => item.repeatField?.includes(systemAsset.type));

    if (page) {
      systemGroups.push(
        buildSystemGroup(page, systemAsset, parent.asset_id, fields, parsed.doc, visibility),
      );
    } else {
      systemGroups.push({
        assetId: systemAsset.asset_id,
        name: systemAsset.name,
        type: systemAsset.type,
        repeatField,
        pageId: '',
        tasks: [],
        componentGroups: findComponentGroupsForSystem(fields, systemAsset, parent.asset_id, visibility),
      });
    }
  }

  for (const page of repeatPages) {
    if (!page.repeatField) {
      continue;
    }
    const alreadyMapped = systemGroups.some((group) => group.repeatField === page.repeatField);
    if (alreadyMapped) {
      continue;
    }

    systemGroups.push(
      buildSystemGroup(page, undefined, parent.asset_id, fields, parsed.doc, visibility, page.repeatField),
    );
  }

  const orphanComponentGroups = findOrphanComponentGroups(
    fields,
    systemGroups,
    parent.asset_id,
    visibility,
  );

  return {
    assetId: parent.asset_id,
    name: parent.name,
    type: parent.type,
    systemGroups,
    orphanComponentGroups,
  };
}

function buildFallbackParentGroup(
  parsed: ParsedJoydoc,
  fields: JoydocField[],
  systemAssets: AssetRecord[],
  assetContext: AssetContext,
  visibility: LogicVisibilityState,
): ParentTaskGroup {
  const repeatPages = parsed.pages.filter((page) => page.repeatField);
  const systemGroups = repeatPages.map((page) =>
    buildSystemGroup(page, systemAssets[0], undefined, fields, parsed.doc, visibility, page.repeatField),
  );

  return {
    name: assetContext.locationName,
    type: 'site',
    systemGroups,
    orphanComponentGroups: findOrphanComponentGroups(fields, systemGroups, undefined, visibility),
  };
}

function buildSystemGroup(
  page: ParsedJoydoc['pages'][number],
  systemAsset: AssetRecord | undefined,
  parentAssetId: number | undefined,
  fields: JoydocField[],
  doc: ParsedJoydoc['doc'],
  visibility: LogicVisibilityState,
  repeatFieldOverride?: string,
): SystemTaskGroup {
  const repeatField = repeatFieldOverride ?? page.repeatField ?? '';
  const pageFields = page.fields.filter(
    ({ field }) => !isDisplayOnlyField(field) && field.type !== 'collection',
  );

  const systemTasks: InspectionTask[] = [];
  if (pageFields.length && systemAsset) {
    const fieldIds = pageFields
      .filter(({ field }) => visibility.isFieldVisible(field._id))
      .map(({ field }) => field._id);
    const bindings = buildRepeatPageBindings(doc, page, systemAsset.asset_id, fieldIds);
    const fieldRefs = bindings.map((binding) => {
      if (binding.kind === 'repeat_row') {
        return {
          fieldId: binding.fieldId,
          bindingKind: 'repeat_row' as const,
          repeatCollectionId: binding.repeatCollectionId,
          assetId: binding.assetId,
          rowIndex: binding.rowIndex,
          columnId: binding.columnId,
        };
      }
      if (binding.kind === 'scalar') {
        return { fieldId: binding.fieldId, bindingKind: 'scalar' as const };
      }
      throw new Error(`Unexpected binding kind in repeat page: ${(binding as FieldBinding).kind}`);
    });

    systemTasks.push({
      id: `system-${systemAsset.asset_id}`,
      scope: 'system',
      title: `Inspect ${systemAsset.name}`,
      subtitle: `${pageFields.length} checks`,
      status: 'pending',
      pageId: page.page._id,
      assetId: systemAsset.asset_id,
      parentAssetId,
      systemAssetId: systemAsset.asset_id,
      fieldRefs,
    });
  } else if (pageFields.length) {
    systemTasks.push({
      id: `system-${page.page._id}`,
      scope: 'system',
      title: `Inspect ${humanizeIdentifier(repeatField)}`,
      subtitle: `${pageFields.length} checks`,
      status: 'pending',
      pageId: page.page._id,
      parentAssetId,
      fieldRefs: pageFields.map(({ field }) => ({ fieldId: field._id, bindingKind: 'scalar' as const })),
    });
  }

  const componentGroups = findComponentGroupsForSystem(
    fields,
    systemAsset,
    parentAssetId,
    visibility,
  );

  return {
    assetId: systemAsset?.asset_id,
    name: systemAsset?.name ?? humanizeIdentifier(repeatField),
    type: systemAsset?.type ?? collectionIdentifierToAssetType(repeatField),
    repeatField,
    pageId: page.page._id,
    tasks: systemTasks,
    componentGroups,
  };
}

function findComponentGroupsForSystem(
  fields: JoydocField[],
  systemAsset: AssetRecord | undefined,
  parentAssetId?: number,
  visibility?: LogicVisibilityState,
): ComponentTaskGroup[] {
  const collections = fields.filter(
    (field) =>
      field.type === 'collection' &&
      field.identifier?.startsWith('servicetrade_assets_') &&
      !isSystemCollection(field.identifier),
  );

  const groups: ComponentTaskGroup[] = [];

  for (const collection of collections) {
    if (visibility && !visibility.isCollectionVisible(collection._id)) {
      continue;
    }

    const rows = Array.isArray(collection.value) ? (collection.value as CollectionRow[]) : [];
    const linkedRows = rows.filter((row) => rowMatchesSystem(row, systemAsset?.asset_id));

    if (!linkedRows.length) {
      continue;
    }

    groups.push({
      collectionId: collection._id,
      collectionIdentifier: collection.identifier ?? collection._id,
      title: fieldLabel(collection),
      systemAssetId: systemAsset?.asset_id,
      parentAssetId,
      tasks: buildComponentTasks(collection, systemAsset?.asset_id, parentAssetId, linkedRows, visibility),
    });
  }

  return groups;
}

function findOrphanComponentGroups(
  fields: JoydocField[],
  systemGroups: SystemTaskGroup[],
  parentAssetId?: number,
  visibility?: LogicVisibilityState,
): ComponentTaskGroup[] {
  const assignedCollectionIds = new Set(
    systemGroups.flatMap((group) => group.componentGroups.map((item) => item.collectionId)),
  );

  const systemAssetIds = new Set(
    systemGroups.map((group) => group.assetId).filter((id): id is number => id != null),
  );

  const collections = fields.filter(
    (field) =>
      field.type === 'collection' &&
      field.identifier?.startsWith('servicetrade_assets_') &&
      !isSystemCollection(field.identifier),
  );

  const groups: ComponentTaskGroup[] = [];

  for (const collection of collections) {
    if (visibility && !visibility.isCollectionVisible(collection._id)) {
      continue;
    }

    const rows = Array.isArray(collection.value) ? (collection.value as CollectionRow[]) : [];
    const orphanRows = rows.filter((row) => {
      const rowSystemId =
        typeof row.system_asset_id === 'number' ? row.system_asset_id : undefined;
      if (rowSystemId == null) {
        return true;
      }
      return !systemAssetIds.has(rowSystemId);
    });

    if (!orphanRows.length) {
      continue;
    }

    if (assignedCollectionIds.has(collection._id) && orphanRows.length === rows.length) {
      // Collection is only on systems via linked rows; skip if all rows are linked elsewhere
      continue;
    }

    groups.push({
      collectionId: collection._id,
      collectionIdentifier: collection.identifier ?? collection._id,
      title: fieldLabel(collection),
      parentAssetId,
      tasks: buildComponentTasks(collection, undefined, parentAssetId, orphanRows, visibility),
    });
  }

  return groups;
}

function buildComponentTasks(
  collection: JoydocField,
  systemAssetId?: number,
  parentAssetId?: number,
  rowsOverride?: CollectionRow[],
  visibility?: LogicVisibilityState,
): InspectionTask[] {
  const schemaKey = Object.keys(collection.schema ?? {})[0];
  const columns = schemaKey ? collection.schema?.[schemaKey]?.tableColumns ?? [] : [];
  const inputColumns = columns.filter((column) => column.type !== 'block');
  const rows = rowsOverride ?? (Array.isArray(collection.value) ? (collection.value as CollectionRow[]) : []);

  return rows.map((row, rowIndex) => {
    const visibleColumns = inputColumns.filter((column) =>
      visibility ? visibility.isColumnVisible(collection._id, column._id, row) : true,
    );

    if (!visibleColumns.length) {
      return null;
    }

    const label = componentRowLabel(row, columns, rowIndex);
    return {
      id: `component-${collection._id}-${rowIndex}`,
      scope: 'component' as const,
      title: label,
      subtitle: `${visibleColumns.length} checks`,
      status: 'pending' as const,
      collectionId: collection._id,
      rowIndex,
      systemAssetId,
      parentAssetId,
      assetId: typeof row.asset_id === 'number' ? row.asset_id : undefined,
      fieldRefs: visibleColumns.map((column) => ({
        fieldId: collection._id,
        collectionId: collection._id,
        rowIndex,
        columnId: column._id,
        bindingKind: 'collection_cell' as const,
      })),
    };
  }).filter((task) => task != null) as InspectionTask[];
}

function componentRowLabel(
  row: CollectionRow,
  columns: Array<{ _id: string; identifier?: string; title?: string }>,
  rowIndex: number,
): string {
  const makeColumn = columns.find(
    (column) =>
      column.identifier?.includes('manufacturer') ||
      column.identifier?.includes('make') ||
      column.title?.toLowerCase().includes('manufacturer'),
  );
  const modelColumn = columns.find(
    (column) =>
      column.identifier?.includes('model') || column.title?.toLowerCase().includes('model'),
  );
  const locationColumn = columns.find(
    (column) =>
      column.identifier?.includes('location') || column.title?.toLowerCase().includes('location'),
  );

  const make = makeColumn ? String(row[makeColumn._id] ?? '').trim() : '';
  const model = modelColumn ? String(row[modelColumn._id] ?? '').trim() : '';
  const location = locationColumn ? String(row[locationColumn._id] ?? '').trim() : '';

  if (make && model) {
    return location ? `${make} ${model} · ${location}` : `${make} ${model}`;
  }
  if (make) {
    return make;
  }
  if (location) {
    return location;
  }
  return `Item ${rowIndex + 1}`;
}

function rowMatchesSystem(row: CollectionRow, systemAssetId?: number): boolean {
  if (systemAssetId == null) {
    return false;
  }

  const rowSystemId =
    typeof row.system_asset_id === 'number'
      ? row.system_asset_id
      : typeof row.parent_id === 'number'
        ? row.parent_id
        : undefined;

  return rowSystemId === systemAssetId;
}

function isSystemCollection(identifier: string): boolean {
  const assetType = collectionIdentifierToAssetType(identifier);
  return isSystemAssetType(assetType);
}

export function addManualSystemAsset(
  assetContext: AssetContext,
  parentAssetId: number | undefined,
  name: string,
  type: string,
): AssetContext {
  return {
    ...assetContext,
    assets: [...assetContext.assets, createManualAsset(name, type, parentAssetId)],
  };
}

export function addManualParentAsset(assetContext: AssetContext, name: string): AssetContext {
  return {
    ...assetContext,
    assets: [...assetContext.assets, createManualAsset(name, 'building_group', null)],
  };
}

export function taskFieldRefsToIds(task: InspectionTask): string[] {
  return [...new Set(task.fieldRefs.map((ref) => ref.fieldId))];
}
