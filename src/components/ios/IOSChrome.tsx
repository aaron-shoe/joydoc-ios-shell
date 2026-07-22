import type { ReactNode } from 'react';

interface IOSNavBarProps {
  title: string;
  leading?: ReactNode;
  trailing?: ReactNode;
}

export function IOSNavBar({ title, leading, trailing }: IOSNavBarProps) {
  return (
    <header className="ios-nav-bar">
      <div className="ios-nav-button ios-nav-button--leading">{leading}</div>
      <div className="ios-nav-title">{title}</div>
      <div className="ios-nav-button ios-nav-button--trailing">{trailing}</div>
    </header>
  );
}

interface IOSLargeTitleProps {
  title: string;
  subtitle?: string;
}

export function IOSLargeTitle({ title, subtitle }: IOSLargeTitleProps) {
  return (
    <div>
      <h1 className="ios-nav-large-title">{title}</h1>
      {subtitle ? <div className="ios-section-header">{subtitle}</div> : null}
    </div>
  );
}

interface IOSGroupedListProps {
  children: ReactNode;
}

export function IOSGroupedList({ children }: IOSGroupedListProps) {
  return <div className="ios-grouped-list">{children}</div>;
}

interface IOSListRowProps {
  label: ReactNode;
  value?: ReactNode;
  chevron?: boolean;
  onClick?: () => void;
  children?: ReactNode;
}

export function IOSListRow({ label, value, chevron, onClick, children }: IOSListRowProps) {
  const interactive = Boolean(onClick);

  return (
    <div
      className={`ios-list-row${interactive ? ' ios-list-row--nav' : ''}`}
      onClick={onClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
    >
      <div className="ios-row-label">{label}</div>
      {children}
      {value ? <div className="ios-row-value">{value}</div> : null}
      {chevron ? <span className="ios-row-chevron">›</span> : null}
    </div>
  );
}

interface IOSSectionProps {
  title?: string;
  children: ReactNode;
}

export function IOSSection({ title, children }: IOSSectionProps) {
  return (
    <section className="ios-section">
      {title ? <div className="ios-section-header">{title}</div> : null}
      {children}
    </section>
  );
}

interface IOSButtonProps {
  label: string;
  onClick?: () => void;
  variant?: 'primary' | 'plain' | 'destructive';
  disabled?: boolean;
}

export function IOSButton({ label, onClick, variant = 'primary', disabled }: IOSButtonProps) {
  const className = [
    'ios-button',
    variant === 'plain' ? 'ios-button--plain' : '',
    variant === 'destructive' ? 'ios-button--destructive' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type="button" className={className} onClick={onClick} disabled={disabled}>
      {label}
    </button>
  );
}

export function IOSSafeArea({ children }: { children?: ReactNode }) {
  return <div className="ios-safe-area">{children}</div>;
}
