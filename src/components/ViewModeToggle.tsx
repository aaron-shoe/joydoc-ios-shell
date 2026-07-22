export type ViewMode = 'pages' | 'tasks';

interface ViewModeToggleProps {
  mode: ViewMode;
  onChange: (mode: ViewMode) => void;
}

export function ViewModeToggle({ mode, onChange }: ViewModeToggleProps) {
  return (
    <div className="ios-segmented-control" role="tablist" aria-label="View mode">
      <button
        type="button"
        className={`ios-segment${mode === 'pages' ? ' ios-segment--active' : ''}`}
        onClick={() => onChange('pages')}
        role="tab"
        aria-selected={mode === 'pages'}
      >
        Pages
      </button>
      <button
        type="button"
        className={`ios-segment${mode === 'tasks' ? ' ios-segment--active' : ''}`}
        onClick={() => onChange('tasks')}
        role="tab"
        aria-selected={mode === 'tasks'}
      >
        Tasks
      </button>
    </div>
  );
}

interface ProgressHeaderProps {
  percent: number;
  complete: number;
  total: number;
  locationName: string;
}

export function ProgressHeader({ percent, complete, total, locationName }: ProgressHeaderProps) {
  return (
    <div className="ios-progress-card">
      <div className="ios-progress-meta">
        <span>{locationName}</span>
        <span>
          {complete}/{total} complete
        </span>
      </div>
      <div className="ios-progress-track">
        <div className="ios-progress-fill" style={{ width: `${percent}%` }} />
      </div>
      <div className="ios-progress-percent">{percent}%</div>
    </div>
  );
}

export function TaskStatusIcon({ status }: { status: 'pending' | 'in_progress' | 'complete' }) {
  const symbol = status === 'complete' ? '✓' : status === 'in_progress' ? '◐' : '○';
  const className = `ios-task-status ios-task-status--${status}`;
  return <span className={className} aria-hidden="true">{symbol}</span>;
}
