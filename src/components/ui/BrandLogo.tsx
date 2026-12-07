import React from 'react';

interface BrandLogoProps {
  logoUrl?: string | null;
  companyName?: string;
  primaryColor?: string;
  accentColor?: string;
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  logoUrl,
  companyName = 'ACJ',
  size = 'md',
  showWordmark = true,
}) => {
  const iconDim = size === 'sm' ? 30 : size === 'lg' ? 116 : 38;
  const fontSize = size === 'sm' ? 16 : size === 'lg' ? 22 : 18.5;
  const resolvedSrc = logoUrl || '/acj-logo.jpg';

  if (size === 'lg') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        <img
          src={resolvedSrc}
          alt={companyName}
          style={{
            width: iconDim,
            height: iconDim,
            objectFit: 'contain',
            borderRadius: 12,
            background: '#FFFFFF',
          }}
        />
        {logoUrl && showWordmark && (
          <span
            style={{
              fontSize,
              fontWeight: 700,
              letterSpacing: '0.06em',
              color: 'var(--acj-graphite)',
            }}
          >
            {companyName}
          </span>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <img
        src={resolvedSrc}
        alt={companyName}
        style={{
          width: iconDim,
          height: iconDim,
          objectFit: 'contain',
          borderRadius: 8,
          background: '#FFFFFF',
          border: '1px solid var(--acj-border)',
          padding: 2,
          flexShrink: 0,
        }}
      />
      {showWordmark && (
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
          <span
            style={{
              fontSize,
              fontWeight: 700,
              letterSpacing: '0.06em',
              color: 'var(--acj-graphite)',
            }}
          >
            {companyName}
          </span>
        </div>
      )}
    </div>
  );
};
