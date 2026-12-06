import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) => {
  return (
    <div
      className="acj-card"
      style={{
        padding: '44px 24px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 10,
      }}
    >
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: 12,
          background: 'var(--acj-light-gray)',
          color: 'var(--acj-primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={22} />
      </div>
      <h3 style={{ fontSize: 15.5, fontWeight: 600, color: 'var(--acj-graphite)' }}>{title}</h3>
      <p style={{ fontSize: 13, color: 'var(--acj-graphite-muted)', maxWidth: 420 }}>
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          className="acj-btn acj-btn-primary"
          style={{ marginTop: 6 }}
          onClick={onAction}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};
