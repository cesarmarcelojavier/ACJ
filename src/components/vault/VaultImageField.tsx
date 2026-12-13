import React, { useState } from 'react';
import { Camera, Grid, Link as LinkIcon, Upload, X } from 'lucide-react';
import {
  convertGoogleDriveImageLink,
  isExternalImageUrl,
  uploadVaultImage,
} from '@/services/vaultService';
import { SignedImage } from '@/components/ui/SignedImage';
import { parsePatternValue, VaultPatternDiagram } from './VaultPatternDiagram';
import { VaultPatternModal } from './VaultPatternModal';

interface VaultImageFieldProps {
  title: string;
  hint: string;
  value: string;
  kind: 'qr' | 'pattern';
  onChange: (nextValue: string) => void;
}

export const VaultImageField: React.FC<VaultImageFieldProps> = ({
  title,
  hint,
  value,
  kind,
  onChange,
}) => {
  const [mode, setMode] = useState<'file' | 'drive'>('file');
  const [driveInput, setDriveInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [patternModalOpen, setPatternModalOpen] = useState(false);

  const parsedPattern = kind === 'pattern' ? parsePatternValue(value) : null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const path = await uploadVaultImage(file, kind);
      onChange(path);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAttachDrive = () => {
    setError(null);
    if (!driveInput.trim()) {
      setError('Ingresá un enlace de Google Drive.');
      return;
    }
    const converted = convertGoogleDriveImageLink(driveInput);
    if (!converted) {
      setError('El enlace no parece válido para Google Drive.');
      return;
    }
    onChange(converted);
    setDriveInput('');
  };

  return (
    <div className="acj-card acj-card-padded" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div>
        <h3 style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--acj-graphite)' }}>{title}</h3>
        <p className="acj-help-text" style={{ marginTop: 2 }}>
          {hint}
        </p>
      </div>

      {value ? (
        <div
          style={{
            position: 'relative',
            border: '1px solid var(--acj-border)',
            borderRadius: 8,
            background: 'var(--acj-surface-subtle)',
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {parsedPattern ? (
            <>
              <VaultPatternDiagram sequence={parsedPattern} size={190} />
              <button
                type="button"
                className="acj-btn acj-btn-secondary acj-btn-sm"
                onClick={() => setPatternModalOpen(true)}
              >
                <Grid size={14} /> Redibujar patrón
              </button>
            </>
          ) : isExternalImageUrl(value) ? (
            <img
              src={value}
              alt={title}
              style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 6 }}
            />
          ) : (
            <SignedImage
              bucket="vault-files"
              storagePath={value}
              alt={title}
              style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 6 }}
            />
          )}
          <button
            type="button"
            className="acj-btn acj-btn-secondary acj-btn-sm"
            style={{ position: 'absolute', top: 8, right: 8, padding: '4px 7px' }}
            onClick={() => {
              onChange('');
              setError(null);
            }}
            title="Quitar"
            aria-label="Quitar"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {kind === 'pattern' && (
            <button
              type="button"
              className="acj-btn acj-btn-primary acj-btn-sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => setPatternModalOpen(true)}
            >
              <Grid size={14} /> Insertar Patrón
            </button>
          )}

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`acj-btn acj-btn-sm ${
                mode === 'file' ? 'acj-btn-primary' : 'acj-btn-secondary'
              }`}
              onClick={() => {
                setMode('file');
                setError(null);
              }}
            >
              <Upload size={14} /> Archivo / Cámara
            </button>
            <button
              type="button"
              className={`acj-btn acj-btn-sm ${
                mode === 'drive' ? 'acj-btn-primary' : 'acj-btn-secondary'
              }`}
              onClick={() => {
                setMode('drive');
                setError(null);
              }}
            >
              <LinkIcon size={14} /> Enlace Drive
            </button>
          </div>

          {mode === 'file' ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <label className="acj-btn acj-btn-secondary acj-btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> {uploading ? 'Subiendo...' : 'Subir imagen'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={handleFileChange}
                  disabled={uploading}
                />
              </label>
              <label className="acj-btn acj-btn-secondary acj-btn-sm" style={{ cursor: 'pointer' }}>
                <Camera size={14} /> Cámara
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  hidden
                  onChange={handleFileChange}
                  disabled={uploading}
                />
              </label>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="url"
                className="acj-input"
                placeholder="https://drive.google.com/file/d/..."
                value={driveInput}
                onChange={(e) => setDriveInput(e.target.value)}
              />
              <button
                type="button"
                className="acj-btn acj-btn-secondary acj-btn-sm"
                onClick={handleAttachDrive}
              >
                Vincular
              </button>
            </div>
          )}
        </div>
      )}

      {error && <div className="acj-error-text">{error}</div>}

      {kind === 'pattern' && (
        <VaultPatternModal
          open={patternModalOpen}
          onClose={() => setPatternModalOpen(false)}
          onConfirm={(serialized) => onChange(serialized)}
        />
      )}
    </div>
  );
};
