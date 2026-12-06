import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertCircle, Lock, Mail } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { isSupabaseConfigured } from '@/integrations/supabase/client';
import { isValidEmail } from '@/utils/validators';
import { BrandLogo } from '@/components/ui/BrandLogo';

export const LoginPage: React.FC = () => {
  const { profile, loading, authError, signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && profile) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidEmail(email)) {
      setError('Ingresá un correo electrónico válido.');
      return;
    }
    if (!password) {
      setError('Ingresá tu contraseña.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(180deg, #E9EEF4 0%, #F6F8FB 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        className="acj-card"
        style={{
          width: '100%',
          maxWidth: 420,
          padding: '32px 28px',
          boxShadow: 'var(--acj-shadow-md)',
        }}
      >
        <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'center' }}>
          <BrandLogo size="lg" />
        </div>

        <h1
          style={{
            fontSize: 18,
            fontWeight: 700,
            color: 'var(--acj-graphite)',
            textAlign: 'center',
          }}
        >
          Ingreso al sistema
        </h1>
        <p
          style={{
            fontSize: 13,
            color: 'var(--acj-graphite-muted)',
            textAlign: 'center',
            marginTop: 4,
            marginBottom: 22,
          }}
        >
          Acceso restringido al equipo habilitado por administración.
        </p>

        {!isSupabaseConfigured && (
          <div className="acj-alert acj-alert-info" style={{ marginBottom: 16 }}>
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Configuración pendiente:</strong> definí <code>VITE_SUPABASE_URL</code> y{' '}
              <code>VITE_SUPABASE_ANON_KEY</code> en tu archivo <code>.env</code> siguiendo la
              guía de instalación.
            </div>
          </div>
        )}

        {(error || authError) && (
          <div className="acj-alert acj-alert-error" style={{ marginBottom: 16 }}>
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error || authError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="acj-field">
            <label className="acj-label" htmlFor="login-email">
              Correo electrónico
            </label>
            <div style={{ position: 'relative' }}>
              <Mail
                size={16}
                style={{
                  position: 'absolute',
                  left: 11,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--acj-graphite-muted)',
                }}
              />
              <input
                id="login-email"
                type="email"
                className="acj-input"
                style={{ paddingLeft: 34 }}
                placeholder="nombre@empresa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                disabled={submitting || !isSupabaseConfigured}
              />
            </div>
          </div>

          <div className="acj-field">
            <label className="acj-label" htmlFor="login-password">
              Contraseña
            </label>
            <div style={{ position: 'relative' }}>
              <Lock
                size={16}
                style={{
                  position: 'absolute',
                  left: 11,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--acj-graphite-muted)',
                }}
              />
              <input
                id="login-password"
                type="password"
                className="acj-input"
                style={{ paddingLeft: 34 }}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                disabled={submitting || !isSupabaseConfigured}
              />
            </div>
          </div>

          <button
            type="submit"
            className="acj-btn acj-btn-primary"
            style={{ width: '100%', marginTop: 6, padding: '11px 16px' }}
            disabled={submitting || !isSupabaseConfigured}
          >
            {submitting ? 'Ingresando...' : 'Iniciar sesión'}
          </button>
        </form>
      </div>
    </div>
  );
};
