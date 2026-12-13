import React, { useCallback, useRef, useState } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { getGridNodeCoords, serializePatternValue } from './VaultPatternDiagram';

interface VaultPatternModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (serializedPattern: string) => void;
}

const MIDDLE_NODE_MAP: Record<string, number> = {
  '0-2': 1,
  '2-0': 1,
  '3-5': 4,
  '5-3': 4,
  '6-8': 7,
  '8-6': 7,
  '0-6': 3,
  '6-0': 3,
  '1-7': 4,
  '7-1': 4,
  '2-8': 5,
  '8-2': 5,
  '0-8': 4,
  '8-0': 4,
  '2-6': 4,
  '6-2': 4,
};

const MIN_PATTERN_POINTS = 4;

export const VaultPatternModal: React.FC<VaultPatternModalProps> = ({
  open,
  onClose,
  onConfirm,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [step, setStep] = useState<1 | 2>(1);
  const [firstPattern, setFirstPattern] = useState<number[]>([]);
  const [activePattern, setActivePattern] = useState<number[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const resetAll = useCallback(() => {
    setStep(1);
    setFirstPattern([]);
    setActivePattern([]);
    setIsDrawing(false);
    setPointerPos(null);
    setError(null);
    setConfirmed(false);
  }, []);

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const getSvgPoint = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * 220,
      y: ((clientY - rect.top) / rect.height) * 220,
    };
  };

  const findHitNode = (pt: { x: number; y: number }): number | null => {
    for (let i = 0; i < 9; i++) {
      const node = getGridNodeCoords(i);
      const dist = Math.hypot(pt.x - node.x, pt.y - node.y);
      if (dist <= 22) return i;
    }
    return null;
  };

  const appendNode = useCallback((seq: number[], nextNode: number): number[] => {
    if (seq.includes(nextNode)) return seq;
    if (seq.length === 0) return [nextNode];
    const last = seq[seq.length - 1];
    const mid = MIDDLE_NODE_MAP[`${last}-${nextNode}`];
    if (mid !== undefined && !seq.includes(mid)) {
      return [...seq, mid, nextNode];
    }
    return [...seq, nextNode];
  }, []);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (confirmed) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getSvgPoint(e.clientX, e.clientY);
    if (!pt) return;
    setError(null);
    setIsDrawing(true);
    setPointerPos(pt);
    const hit = findHitNode(pt);
    setActivePattern(hit !== null ? [hit] : []);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawing || confirmed) return;
    const pt = getSvgPoint(e.clientX, e.clientY);
    if (!pt) return;
    setPointerPos(pt);
    const hit = findHitNode(pt);
    if (hit !== null) {
      setActivePattern((prev) => appendNode(prev, hit));
    }
  };

  const finishStroke = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    setPointerPos(null);

    if (activePattern.length < MIN_PATTERN_POINTS) {
      setError(`Dibujá al menos ${MIN_PATTERN_POINTS} puntos conectados.`);
      setActivePattern([]);
      return;
    }

    if (step === 1) {
      setFirstPattern(activePattern);
      setActivePattern([]);
      setStep(2);
      setError(null);
    } else {
      const matches =
        activePattern.length === firstPattern.length &&
        activePattern.every((v, idx) => v === firstPattern[idx]);

      if (!matches) {
        setError('El patrón no coincide con el primero. Volvé a dibujarlo para confirmar.');
        setActivePattern([]);
        return;
      }

      setError(null);
      setConfirmed(true);
    }
  };

  const displayedSequence = confirmed ? firstPattern : activePattern;
  const displayedPoints = displayedSequence.map((idx) => getGridNodeCoords(idx));
  const polylineStr = displayedPoints.map((p) => `${p.x},${p.y}`).join(' ');
  const lastPoint = displayedPoints[displayedPoints.length - 1];

  return (
    <Modal
      open={open}
      title="Insertar patrón de desbloqueo"
      subtitle={
        confirmed
          ? 'Patrón confirmado correctamente'
          : step === 1
          ? 'Paso 1 de 2: Mantené presionado el mouse y conectá los puntos'
          : 'Paso 2 de 2: Dibujá el mismo patrón nuevamente para confirmar'
      }
      onClose={handleClose}
      maxWidth={420}
      footer={
        <>
          <button
            type="button"
            className="acj-btn acj-btn-secondary"
            onClick={resetAll}
          >
            <RotateCcw size={14} /> Reiniciar
          </button>
          <button type="button" className="acj-btn acj-btn-secondary" onClick={handleClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="acj-btn acj-btn-primary"
            disabled={!confirmed}
            onClick={() => {
              onConfirm(serializePatternValue(firstPattern));
              resetAll();
              onClose();
            }}
          >
            Guardar patrón
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
        {/* Indicador de pasos */}
        <div style={{ display: 'flex', gap: 8, width: '100%', justifyContent: 'center' }}>
          <span
            className={`acj-badge ${
              step === 1 && !confirmed ? 'acj-badge-primary' : 'acj-badge-success'
            }`}
          >
            1. Dibujar patrón
          </span>
          <span
            className={`acj-badge ${
              confirmed
                ? 'acj-badge-success'
                : step === 2
                ? 'acj-badge-primary'
                : 'acj-badge-neutral'
            }`}
          >
            2. Confirmar patrón
          </span>
        </div>

        {error && (
          <div className="acj-alert acj-alert-error" style={{ width: '100%' }}>
            {error}
          </div>
        )}

        {confirmed && (
          <div className="acj-alert acj-alert-success" style={{ width: '100%', alignItems: 'center' }}>
            <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
            <span>Patrón verificado ({firstPattern.length} puntos). Hacé clic en Guardar patrón.</span>
          </div>
        )}

        <svg
          ref={svgRef}
          width={256}
          height={256}
          viewBox="0 0 220 220"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          style={{
            background: 'var(--acj-surface-subtle)',
            border: '1px solid var(--acj-border-strong)',
            borderRadius: 12,
            touchAction: 'none',
            userSelect: 'none',
            cursor: confirmed ? 'default' : 'crosshair',
          }}
        >
          {displayedPoints.length >= 2 && (
            <polyline
              points={polylineStr}
              fill="none"
              stroke={confirmed ? 'var(--acj-success)' : 'var(--acj-primary)'}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {isDrawing && lastPoint && pointerPos && (
            <line
              x1={lastPoint.x}
              y1={lastPoint.y}
              x2={pointerPos.x}
              y2={pointerPos.y}
              stroke="var(--acj-primary)"
              strokeWidth="3"
              strokeDasharray="5 5"
              strokeLinecap="round"
            />
          )}

          {Array.from({ length: 9 }).map((_, idx) => {
            const { x, y } = getGridNodeCoords(idx);
            const orderIdx = displayedSequence.indexOf(idx);
            const selected = orderIdx !== -1;

            return (
              <g key={idx}>
                {selected && (
                  <circle
                    cx={x}
                    cy={y}
                    r={18}
                    fill={
                      confirmed
                        ? 'rgba(62, 107, 88, 0.14)'
                        : 'rgba(41, 78, 121, 0.14)'
                    }
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={selected ? 12.5 : 10}
                  fill={
                    selected
                      ? confirmed
                        ? 'var(--acj-success)'
                        : 'var(--acj-primary)'
                      : '#FFFFFF'
                  }
                  stroke={
                    selected
                      ? confirmed
                        ? 'var(--acj-success)'
                        : 'var(--acj-primary)'
                      : '#B8C5D6'
                  }
                  strokeWidth="2.2"
                />
                {selected ? (
                  <text
                    x={x}
                    y={y + 3.8}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill="#FFFFFF"
                  >
                    {orderIdx + 1}
                  </text>
                ) : (
                  <circle cx={x} cy={y} r={3.2} fill="#8B99AC" />
                )}
              </g>
            );
          })}
        </svg>

        <p className="acj-help-text" style={{ textAlign: 'center' }}>
          {confirmed
            ? 'Podés guardar este patrón o presionar Reiniciar para dibujar otro.'
            : 'Mantené presionado el botón izquierdo del mouse (o el dedo) y arrastrá sin soltar hasta completar el patrón.'}
        </p>
      </div>
    </Modal>
  );
};
