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
  primaryColor = '#294E79',
  accentColor = '#D5A66D',
  size = 'md',
  showWordmark = true,
}) => {
  const iconDim = size === 'sm' ? 28 : size === 'lg' ? 44 : 34;
  const fontSize = size === 'sm' ? 16 : size === 'lg' ? 24 : 19;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: size === 'lg' ? 12 : 10 }}>
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={companyName}
          style={{
            width: iconDim,
            height: iconDim,
            objectFit: 'contain',
            borderRadius: 8,
            background: '#FFFFFF',
            border: '1px solid var(--acj-border)',
            padding: 2,
          }}
        />
      ) : (
        <svg
          width={iconDim}
          height={iconDim}
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          style={{ flexShrink: 0 }}
        >
          <rect width="64" height="64" rx="14" fill={primaryColor} />
          <path
            d="M18 44L32 16L46 44"
            stroke="#FFFFFF"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M23 36H41"
            stroke={accentColor}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <rect x="29.5" y="42" width="5" height="5" rx="1" fill="#E9EEF4" />
        </svg>
      )}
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
          {size === 'lg' && (
            <span style={{ fontSize: 11.5, color: 'var(--acj-graphite-muted)', marginTop: 2 }}>
              Gestión Técnica y Administrativa
            </span>
          )}
        </div>
      )}
    </div>
  );
};
