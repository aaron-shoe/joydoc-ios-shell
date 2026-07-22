import type { CollectionRow, Joydoc, JoydocField, LogicVisibilityState } from './joydoc';
import type { FieldBinding } from '../lib/joydocBackbone';
import { bindingIsComplete, resolveBinding } from '../lib/joydocBackbone';

export type TaskScope = 'job' | 'parent' | 'system' | 'component';
export type TaskStatus = 'pending' | 'in_progress' | 'complete';

export interface TaskFieldRef {
  fieldId: string;
  collectionId?: string;
  rowIndex?: number;
  columnId?: string;
  /** When set, value resolves through repeat collection row for this asset */
  assetId?: number;
  bindingKind?: 'scalar' | 'collection_cell' | 'repeat_row';
  repeatCollectionId?: string;
}

export interface InspectionTask {
  id: string;
  scope: TaskScope;
  title: string;
  subtitle?: string;
  status: TaskStatus;
  fieldRefs: TaskFieldRef[];
  pageId?: string;
  assetId?: number;
  parentAssetId?: number;
  systemAssetId?: number;
  collectionId?: string;
  rowIndex?: number;
}

export interface ComponentTaskGroup {
  collectionId: string;
  collectionIdentifier: string;
  title: string;
  systemAssetId?: number;
  parentAssetId?: number;
  tasks: InspectionTask[];
}

export interface SystemTaskGroup {
  assetId?: number;
  name: string;
  type: string;
  repeatField: string;
  pageId: string;
  tasks: InspectionTask[];
  componentGroups: ComponentTaskGroup[];
}

export interface ParentTaskGroup {
  assetId?: number;
  name: string;
  type: string;
  systemGroups: SystemTaskGroup[];
  orphanComponentGroups: ComponentTaskGroup[];
}

export interface TaskPlan {
  locationName: string;
  progress: { complete: number; total: number; percent: number };
  jobTasks: InspectionTask[];
  parentGroups: ParentTaskGroup[];
}

export function taskRefToBinding(_doc: Joydoc, ref: TaskFieldRef): FieldBinding {
  if (ref.bindingKind === 'repeat_row' && ref.repeatCollectionId && ref.assetId != null && ref.rowIndex != null && ref.columnId) {
    return {
      kind: 'repeat_row',
      repeatCollectionId: ref.repeatCollectionId,
      assetId: ref.assetId,
      rowIndex: ref.rowIndex,
      columnId: ref.columnId,
      fieldId: ref.fieldId,
    };
  }

  if (ref.collectionId && ref.rowIndex != null && ref.columnId) {
    return {
      kind: 'collection_cell',
      collectionId: ref.collectionId,
      rowIndex: ref.rowIndex,
      columnId: ref.columnId,
    };
  }

  return { kind: 'scalar', fieldId: ref.fieldId };
}

export function isFieldComplete(field: JoydocField, context?: { rowIndex?: number; columnId?: string }): boolean {
  if (field.type === 'collection' && context?.rowIndex != null && context.columnId) {
    const rows = Array.isArray(field.value) ? field.value : [];
    const row = rows[context.rowIndex] as Record<string, unknown> | undefined;
    const value = row?.[context.columnId];
    return hasMeaningfulValue(value, 'text');
  }

  return hasMeaningfulValue(field.value, field.type);
}

function hasMeaningfulValue(value: unknown, type: JoydocField['type']): boolean {
  if (value == null) {
    return false;
  }

  switch (type) {
    case 'checkbox':
      return value === true;
    case 'multiSelect':
      return Array.isArray(value) && value.length > 0;
    case 'number':
      return value !== '' && !Number.isNaN(Number(value));
    case 'signature':
    case 'text':
    case 'textarea':
    case 'email':
    case 'dropdown':
    case 'radio':
    case 'date':
      return String(value).trim().length > 0;
    default:
      return Boolean(value);
  }
}

export function computeTaskStatus(
  task: InspectionTask,
  doc: Joydoc,
  fieldMap: Map<string, JoydocField>,
  visibility: LogicVisibilityState,
): TaskStatus {
  if (!task.fieldRefs.length) {
    return 'pending';
  }

  let completeCount = 0;
  let visibleCount = 0;
  for (const ref of task.fieldRefs) {
    if (ref.columnId && ref.rowIndex != null && ref.collectionId) {
      const collection = fieldMap.get(ref.collectionId);
      const rows = Array.isArray(collection?.value) ? (collection.value as CollectionRow[]) : [];
      const row = rows[ref.rowIndex];
      if (row && !visibility.isColumnVisible(ref.collectionId, ref.columnId, row)) {
        continue;
      }
    } else if (!visibility.isFieldVisible(ref.fieldId)) {
      continue;
    }

    visibleCount += 1;
    const binding = taskRefToBinding(doc, ref);
    const resolved = resolveBinding(doc, binding);
    if (resolved && bindingIsComplete(resolved)) {
      completeCount += 1;
      continue;
    }

    const field = fieldMap.get(ref.fieldId);
    if (!field) {
      continue;
    }
    if (ref.columnId && ref.rowIndex != null) {
      if (isFieldComplete(field, { rowIndex: ref.rowIndex, columnId: ref.columnId })) {
        completeCount += 1;
      }
      continue;
    }
    if (isFieldComplete(field)) {
      completeCount += 1;
    }
  }

  if (visibleCount === 0) {
    return 'pending';
  }
  if (completeCount === 0) {
    return 'pending';
  }
  if (completeCount >= visibleCount) {
    return 'complete';
  }
  return 'in_progress';
}

export function enrichTaskPlanStatuses(
  plan: TaskPlan,
  doc: Joydoc,
  fieldMap: Map<string, JoydocField>,
  visibility: LogicVisibilityState,
): TaskPlan {
  const applyStatus = (task: InspectionTask): InspectionTask => ({
    ...task,
    status: computeTaskStatus(task, doc, fieldMap, visibility),
  });

  const allTasks: InspectionTask[] = [
    ...plan.jobTasks.map(applyStatus),
    ...plan.parentGroups.flatMap((parent) => [
      ...parent.systemGroups.flatMap((system) => [
        ...system.tasks.map(applyStatus),
        ...system.componentGroups.flatMap((group) => group.tasks.map(applyStatus)),
      ]),
      ...parent.orphanComponentGroups.flatMap((group) => group.tasks.map(applyStatus)),
    ]),
  ];

  const complete = allTasks.filter((task) => task.status === 'complete').length;
  const total = allTasks.length;

  return {
    ...plan,
    jobTasks: plan.jobTasks.map(applyStatus),
    parentGroups: plan.parentGroups.map((parent) => ({
      ...parent,
      systemGroups: parent.systemGroups.map((system) => ({
        ...system,
        tasks: system.tasks.map(applyStatus),
        componentGroups: system.componentGroups.map((group) => ({
          ...group,
          tasks: group.tasks.map(applyStatus),
        })),
      })),
      orphanComponentGroups: parent.orphanComponentGroups.map((group) => ({
        ...group,
        tasks: group.tasks.map(applyStatus),
      })),
    })),
    progress: {
      complete,
      total,
      percent: total ? Math.round((complete / total) * 100) : 0,
    },
  };
}
