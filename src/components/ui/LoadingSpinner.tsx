import React from 'react';
import { Loader2 } from 'lucide-react';

export const LoadingSpinner: React.FC<{ label?: string; fullScreen?: boolean }> = ({
  label = 'Cargando información...',
  fullScreen = false,
}) => {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        minHeight: fullScreen ? '100vh' : 220,
        color: 'var(--acj-graphite-muted)',
      }}
    >
      <Loader2
        size={26}
        style={{
          color: 'var(--acj-primary)',
          animation: 'acj-spin 0.9s linear infinite',
        }}
      />
      <span style={{ fontSize: 13 }}>{label}</span>
      <style>{`@keyframes acj-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
};
