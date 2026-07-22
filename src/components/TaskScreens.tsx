import { useMemo } from 'react';
import type { AssetContext } from '../types/assets';
import type { ParsedJoydoc } from '../types/joydoc';
import type { InspectionTask, TaskPlan } from '../types/tasks';
import { resolveBinding, updateBinding } from '../lib/joydocBackbone';
import { isDisplayOnlyField } from '../lib/joydocParser';
import { buildTaskPlan } from '../lib/taskPlanner';
import type { TaskFieldRef } from '../types/tasks';
import { taskRefToBinding } from '../types/tasks';
import { FieldRenderer } from './fields/FieldRenderer';
import {
  IOSButton,
  IOSGroupedList,
  IOSLargeTitle,
  IOSListRow,
  IOSNavBar,
  IOSSafeArea,
  IOSSection,
} from './ios/IOSChrome';
import { FormSetupPanel } from './FormSetupPanel';
import { ProgressHeader, TaskStatusIcon, ViewModeToggle } from './ViewModeToggle';

interface TaskHomeScreenProps {
  parsed: ParsedJoydoc;
  assetContext: AssetContext;
  viewMode: 'pages' | 'tasks';
  onViewModeChange: (mode: 'pages' | 'tasks') => void;
  onOpenTask: (taskId: string) => void;
  onLoadPayload: () => void;
  onAddParentAsset: () => void;
  onAddComponent: (collectionId: string) => void;
  onExport: () => void;
  onFieldChange: (fieldId: string, value: unknown) => void;
}

export function TaskHomeScreen({
  parsed,
  assetContext,
  viewMode,
  onViewModeChange,
  onOpenTask,
  onLoadPayload,
  onAddParentAsset,
  onAddComponent,
  onExport,
  onFieldChange,
}: TaskHomeScreenProps) {
  const plan = useMemo(() => buildTaskPlan(parsed, assetContext), [parsed, assetContext]);

  return (
    <div className="screen-content">
      <IOSNavBar
        title=""
        trailing={
          <button type="button" className="ios-nav-button" onClick={onExport}>
            Export
          </button>
        }
      />
      <IOSLargeTitle title={parsed.doc.name} subtitle="Task-based inspection workflow" />
      <div className="ios-scroll">
        <IOSSection>
          <ViewModeToggle mode={viewMode} onChange={onViewModeChange} />
        </IOSSection>

        <FormSetupPanel parsed={parsed} onFieldChange={onFieldChange} />

        <IOSSection>
          <ProgressHeader
            percent={plan.progress.percent}
            complete={plan.progress.complete}
            total={plan.progress.total}
            locationName={plan.locationName}
          />
        </IOSSection>

        <IOSSection title="Job">
          <IOSGroupedList>
            {plan.jobTasks.map((task) => (
              <TaskRow key={task.id} task={task} onOpen={() => onOpenTask(task.id)} />
            ))}
          </IOSGroupedList>
        </IOSSection>

        {plan.parentGroups.map((parent) => (
          <IOSSection key={parent.assetId ?? parent.name} title={parent.name}>
            {parent.systemGroups.map((system) => (
              <div key={`${parent.assetId}-${system.repeatField}`} className="ios-task-system-block">
                <div className="ios-task-system-label">{system.name}</div>
                <IOSGroupedList>
                  {system.tasks.map((task) => (
                    <TaskRow key={task.id} task={task} onOpen={() => onOpenTask(task.id)} />
                  ))}
                  {system.componentGroups.flatMap((group) => group.tasks.map((task) => (
                    <TaskRow key={task.id} task={task} onOpen={() => onOpenTask(task.id)} />
                  )))}
                  {system.componentGroups.map((group) => (
                    <IOSListRow
                      key={`add-${group.collectionId}`}
                      label={`Add ${group.title.replace(/s$/, '')}`}
                      chevron
                      onClick={() => onAddComponent(group.collectionId)}
                    />
                  ))}
                </IOSGroupedList>
              </div>
            ))}

            {parent.orphanComponentGroups.map((group) => (
              <div key={group.collectionId} className="ios-task-system-block">
                <div className="ios-task-system-label">{group.title}</div>
                <IOSGroupedList>
                  {group.tasks.map((task) => (
                    <TaskRow key={task.id} task={task} onOpen={() => onOpenTask(task.id)} />
                  ))}
                  <IOSListRow
                    label={`Add ${group.title.replace(/s$/, '')}`}
                    chevron
                    onClick={() => onAddComponent(group.collectionId)}
                  />
                </IOSGroupedList>
              </div>
            ))}
          </IOSSection>
        ))}

        <div className="ios-toolbar">
          <IOSButton label="Load ServiceTrade Data" variant="plain" onClick={onLoadPayload} />
          <IOSButton label="Add Building / Area" variant="plain" onClick={onAddParentAsset} />
        </div>

        <IOSSafeArea>
          <div className="ios-footer-note">
            Tasks group Joydoc questions by parent asset → system → component, matching NFPA field workflow.
          </div>
        </IOSSafeArea>
      </div>
    </div>
  );
}

function TaskRow({ task, onOpen }: { task: InspectionTask; onOpen: () => void }) {
  const completedCount = task.status === 'complete' ? task.fieldRefs.length : task.status === 'in_progress' ? 1 : 0;

  return (
    <IOSListRow
      label={
        <span className="ios-task-row-label">
          <TaskStatusIcon status={task.status} />
          <span>{task.title}</span>
        </span>
      }
      value={task.subtitle ?? `${completedCount}/${task.fieldRefs.length}`}
      chevron
      onClick={onOpen}
    />
  );
}

interface TaskDetailScreenProps {
  parsed: ParsedJoydoc;
  assetContext: AssetContext;
  taskId: string;
  onBack: () => void;
  onDocChange: (doc: ParsedJoydoc['doc']) => void;
}

export function TaskDetailScreen({
  parsed,
  assetContext,
  taskId,
  onBack,
  onDocChange,
}: TaskDetailScreenProps) {
  const plan = useMemo(() => buildTaskPlan(parsed, assetContext), [parsed, assetContext]);
  const task = useMemo(() => findTask(plan, taskId), [plan, taskId]);

  const handleBindingChange = (ref: TaskFieldRef, value: unknown) => {
    const binding = taskRefToBinding(parsed.doc, ref);
    onDocChange(updateBinding(parsed.doc, binding, value));
  };

  if (!task) {
    return (
      <div className="screen-content">
        <IOSNavBar
          title="Task"
          leading={
            <button type="button" className="ios-nav-button" onClick={onBack}>
              Back
            </button>
          }
        />
        <div className="ios-empty-state">Task not found.</div>
      </div>
    );
  }

  const scopeLabel =
    task.scope === 'job'
      ? 'Job task'
      : task.scope === 'system'
        ? 'System inspection'
        : task.scope === 'component'
          ? 'Component inspection'
          : 'Parent asset';

  return (
    <div className="screen-content">
      <IOSNavBar
        title={task.title}
        leading={
          <button type="button" className="ios-nav-button" onClick={onBack}>
            Back
          </button>
        }
      />
      <div className="ios-scroll">
        <IOSSection title={scopeLabel}>
          <IOSGroupedList>
            <IOSListRow label="Status" value={task.status.replace('_', ' ')} />
            {task.subtitle ? <IOSListRow label="Scope" value={task.subtitle} /> : null}
          </IOSGroupedList>
        </IOSSection>

        {task.scope === 'component' && task.collectionId != null && task.rowIndex != null ? (
          <IOSSection title="Checks">
            <IOSGroupedList>
              {task.fieldRefs.map((ref) => {
                if (!isRefVisible(parsed, ref)) {
                  return null;
                }
                const binding = taskRefToBinding(parsed.doc, ref);
                const resolved = resolveBinding(parsed.doc, binding);
                if (!resolved) {
                  return null;
                }
                return (
                  <FieldRenderer
                    key={`${ref.columnId}-${task.rowIndex}`}
                    field={resolved.renderField}
                    value={resolved.value}
                    onChange={(value) => handleBindingChange(ref, value)}
                  />
                );
              })}
            </IOSGroupedList>
          </IOSSection>
        ) : (
          <IOSSection title="Checks">
            <IOSGroupedList>
              {task.fieldRefs.map((ref) => {
                if (!isRefVisible(parsed, ref)) {
                  return null;
                }
                const binding = taskRefToBinding(parsed.doc, ref);
                const resolved = resolveBinding(parsed.doc, binding);
                if (!resolved || isDisplayOnlyField(resolved.renderField)) {
                  return null;
                }
                return (
                  <FieldRenderer
                    key={`${ref.fieldId}-${ref.rowIndex ?? ''}-${ref.columnId ?? ''}`}
                    field={resolved.renderField}
                    value={resolved.value}
                    onChange={(value) => handleBindingChange(ref, value)}
                  />
                );
              })}
            </IOSGroupedList>
          </IOSSection>
        )}
        <IOSSafeArea />
      </div>
    </div>
  );
}

function isRefVisible(parsed: ParsedJoydoc, ref: TaskFieldRef): boolean {
  if (ref.columnId && ref.rowIndex != null && ref.collectionId) {
    const collection = parsed.fieldMap.get(ref.collectionId);
    const rows = Array.isArray(collection?.value) ? collection.value : [];
    const row = rows[ref.rowIndex];
    return parsed.visibility.isColumnVisible(ref.collectionId, ref.columnId, row);
  }
  return parsed.visibility.isFieldVisible(ref.fieldId);
}

function findTask(plan: TaskPlan, taskId: string): InspectionTask | undefined {
  const pools = [
    ...plan.jobTasks,
    ...plan.parentGroups.flatMap((parent) => [
      ...parent.systemGroups.flatMap((system) => [
        ...system.tasks,
        ...system.componentGroups.flatMap((group) => group.tasks),
      ]),
      ...parent.orphanComponentGroups.flatMap((group) => group.tasks),
    ]),
  ];
  return pools.find((task) => task.id === taskId);
}

export { findTask, buildTaskPlan };
