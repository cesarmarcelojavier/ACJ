import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';

export function parsePatternValue(value: string | null | undefined): number[] | null {
  if (!value || !value.startsWith('pattern:')) return null;
  const nums = value
    .slice('pattern:'.length)
    .split(',')
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 8);
  return nums.length >= 2 ? nums : null;
}

export function serializePatternValue(sequence: number[]): string {
  return `pattern:${sequence.join(',')}`;
}

export function getGridNodeCoords(index: number): { x: number; y: number } {
  const col = index % 3;
  const row = Math.floor(index / 3);
  const padding = 42;
  const step = 68;
  return {
    x: padding + col * step,
    y: padding + row * step,
  };
}

interface VaultPatternDiagramProps {
  sequence: number[];
  size?: number;
  compact?: boolean;
}

export const VaultPatternDiagram: React.FC<VaultPatternDiagramProps> = ({
  sequence,
  size = 220,
  compact = false,
}) => {
  // activeStep goes from 0 .. sequence.length (then pauses before looping)
  const [activeStep, setActiveStep] = useState<number>(sequence.length);
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    if (sequence.length < 2) return;
    let step = 1;
    setActiveStep(1);

    const interval = window.setInterval(() => {
      step += 1;
      if (step <= sequence.length) {
        setActiveStep(step);
      } else if (step <= sequence.length + 3) {
        // Pausa breve mostrando el trazado completo
        setActiveStep(sequence.length);
      } else {
        step = 1;
        setActiveStep(1);
      }
    }, 520);

    return () => window.clearInterval(interval);
  }, [sequence, cycle]);

  const points = useMemo(() => sequence.map((idx) => getGridNodeCoords(idx)), [sequence]);

  const visibleCount = Math.max(1, Math.min(activeStep, points.length));
  const visiblePoints = points.slice(0, visibleCount);
  const polylinePoints = visiblePoints.map((p) => `${p.x},${p.y}`).join(' ');

  const currentTip = visiblePoints[visiblePoints.length - 1];
  const prevTip = visiblePoints.length >= 2 ? visiblePoints[visiblePoints.length - 2] : null;

  // Compute arrowhead angle for the latest active segment
  const arrowPoints = useMemo(() => {
    if (!prevTip || !currentTip) return null;
    const dx = currentTip.x - prevTip.x;
    const dy = currentTip.y - prevTip.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return null;
    const ux = dx / len;
    const uy = dy / len;
    const tipX = currentTip.x - ux * 15;
    const tipY = currentTip.y - uy * 15;
    const sizeA = 6.5;
    const leftX = tipX - ux * sizeA - uy * (sizeA * 0.55);
    const leftY = tipY - uy * sizeA + ux * (sizeA * 0.55);
    const rightX = tipX - ux * sizeA + uy * (sizeA * 0.55);
    const rightY = tipY - uy * sizeA - ux * (sizeA * 0.55);
    return `${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}`;
  }, [prevTip, currentTip]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: compact ? 6 : 10,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 220 220"
        style={{
          background: '#FFFFFF',
          border: '1px solid var(--acj-border)',
          borderRadius: 10,
          display: 'block',
        }}
        role="img"
        aria-label="Diagrama animado del patrón de desbloqueo"
      >
        {/* Línea guía completa muy tenue */}
        {points.length >= 2 && (
          <polyline
            points={points.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="#E5ECF3"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Trazado animado progresivo */}
        {visiblePoints.length >= 2 && (
          <polyline
            points={polylinePoints}
            fill="none"
            stroke="var(--acj-primary)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transition: 'all 0.25s ease' }}
          />
        )}

        {/* Punta de dirección sutil */}
        {arrowPoints && (
          <polygon points={arrowPoints} fill="var(--acj-primary)" opacity={0.9} />
        )}

        {/* 9 nodos (3x3) */}
        {Array.from({ length: 9 }).map((_, idx) => {
          const { x, y } = getGridNodeCoords(idx);
          const orderIdx = sequence.indexOf(idx);
          const isInPattern = orderIdx !== -1;
          const isReached = isInPattern && orderIdx < visibleCount;
          const isStart = orderIdx === 0;
          const isCurrent = isInPattern && orderIdx === visibleCount - 1;

          return (
            <g key={idx}>
              {isCurrent && (
                <circle
                  cx={x}
                  cy={y}
                  r={17}
                  fill="rgba(41, 78, 121, 0.14)"
                  style={{ transition: 'all 0.25s ease' }}
                />
              )}
              <circle
                cx={x}
                cy={y}
                r={isReached ? 12 : 9}
                fill={
                  isStart && isReached
                    ? '#D5A66D'
                    : isReached
                    ? 'var(--acj-primary)'
                    : '#FFFFFF'
                }
                stroke={
                  isStart && isReached
                    ? '#B58449'
                    : isReached
                    ? 'var(--acj-primary)'
                    : '#C5D0DE'
                }
                strokeWidth="2.2"
                style={{ transition: 'all 0.25s ease' }}
              />
              {isReached ? (
                <text
                  x={x}
                  y={y + 3.5}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  {orderIdx + 1}
                </text>
              ) : (
                <circle cx={x} cy={y} r={3} fill="#9AA7B8" />
              )}
            </g>
          );
        })}
      </svg>

      {!compact && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            maxWidth: size,
            fontSize: 11.5,
            color: 'var(--acj-graphite-muted)',
          }}
        >
          <span>
            <strong style={{ color: '#B58449' }}>1</strong> = Inicio · {sequence.length} puntos
          </span>
          <button
            type="button"
            className="acj-btn acj-btn-ghost acj-btn-sm"
            style={{ padding: '3px 8px', fontSize: 11.5 }}
            onClick={() => setCycle((c) => c + 1)}
          >
            <RotateCcw size={12} /> Repetir
          </button>
        </div>
      )}
    </div>
  );
};
