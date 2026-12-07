import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bell,
  Building2,
  DatabaseBackup,
  Download,
  Lock,
  Palette,
  Save,
  ShieldCheck,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useCompany } from '@/contexts/CompanyContext';
import { supabase } from '@/integrations/supabase/client';
import type { CompanySettings, NotificationPreferences } from '@/types/database';
import { ARGENTINA_PROVINCES, FONT_OPTIONS, ROLE_LABELS } from '@/config/constants';
import { updateCompanySettings, uploadCompanyLogo } from '@/services/settingsService';
import { DocumentPreview } from '@/components/documents/DocumentPreview';

type SettingsTab =
  | 'perfil'
  | 'empresa'
  | 'apariencia'
  | 'equipo'
  | 'notificaciones'
  | 'seguridad'
  | 'respaldos';

export const SettingsPage: React.FC = () => {
  const { profile, isAdmin, refreshProfile, signOut } = useAuth();
  const { settings, logoUrl, refreshSettings } = useCompany();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as SettingsTab) || 'perfil';
  const [tab, setTab] = useState<SettingsTab>(initialTab);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Perfil state
  const [profileForm, setProfileForm] = useState({
    full_name: profile?.full_name || '',
    phone: profile?.phone || '',
    job_title: profile?.job_title || '',
  });

  // Notificaciones preferences
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>({
    task_assigned: profile?.notification_preferences?.task_assigned ?? true,
    task_due_soon: profile?.notification_preferences?.task_due_soon ?? true,
    task_overdue: profile?.notification_preferences?.task_overdue ?? true,
    status_changes: profile?.notification_preferences?.status_changes ?? true,
    new_comments: profile?.notification_preferences?.new_comments ?? true,
    project_created: profile?.notification_preferences?.project_created ?? true,
    quote_approved: profile?.notification_preferences?.quote_approved ?? true,
    document_generated: profile?.notification_preferences?.document_generated ?? true,
    upcoming_events: profile?.notification_preferences?.upcoming_events ?? true,
  });

  // Empresa y Apariencia state
  const [companyForm, setCompanyForm] = useState<Partial<CompanySettings>>({});

  // Seguridad state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    const paramTab = searchParams.get('tab') as SettingsTab | null;
    if (paramTab) setTab(paramTab);
  }, [searchParams]);

  useEffect(() => {
    if (profile) {
      setProfileForm({
        full_name: profile.full_name,
        phone: profile.phone || '',
        job_title: profile.job_title || '',
      });
      setNotifPrefs({ ...profile.notification_preferences });
    }
  }, [profile]);

  useEffect(() => {
    if (settings) {
      setCompanyForm({ ...settings });
    }
  }, [settings]);

  const changeTab = (next: SettingsTab) => {
    setTab(next);
    setError(null);
    setSuccess(null);
    setSearchParams({ tab: next });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    setSuccess(null);
    if (!profileForm.full_name.trim()) {
      setError('El nombre completo es obligatorio.');
      return;
    }
    setSaving(true);
    try {
      const { error: updErr } = await supabase
        .from('profiles')
        .update({
          full_name: profileForm.full_name.trim(),
          phone: profileForm.phone.trim() || null,
          job_title: profileForm.job_title.trim() || null,
        })
        .eq('id', profile.id);
      if (updErr) throw new Error(updErr.message);
      await refreshProfile();
      setSuccess('Perfil actualizado correctamente.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings || !isAdmin) return;
    setError(null);
    setSuccess(null);
    if (!companyForm.company_name?.trim()) {
      setError('El nombre de la empresa es obligatorio.');
      return;
    }

    setSaving(true);
    try {
      await updateCompanySettings(settings.id, {
        company_name: companyForm.company_name.trim(),
        legal_name: companyForm.legal_name?.trim() || null,
        cuit: companyForm.cuit?.trim() || null,
        email: companyForm.email?.trim() || null,
        phone: companyForm.phone?.trim() || null,
        address: companyForm.address?.trim() || null,
        city: companyForm.city?.trim() || null,
        province: companyForm.province?.trim() || null,
        website: companyForm.website?.trim() || null,
        primary_color: companyForm.primary_color || '#294E79',
        secondary_color: companyForm.secondary_color || '#657B72',
        accent_color: companyForm.accent_color || '#D5A66D',
        font_family: companyForm.font_family || 'Inter',
        pdf_header_text: companyForm.pdf_header_text?.trim() || null,
        pdf_footer_text: companyForm.pdf_footer_text?.trim() || null,
        quote_prefix: companyForm.quote_prefix?.trim() || 'PRE',
        proposed_work_prefix: companyForm.proposed_work_prefix?.trim() || 'TP',
        report_prefix: companyForm.report_prefix?.trim() || 'REP',
        instruction_prefix: companyForm.instruction_prefix?.trim() || 'INS',
        default_quote_validity_days: Number(companyForm.default_quote_validity_days || 15),
        default_quote_conditions: companyForm.default_quote_conditions?.trim() || null,
      });
      await refreshSettings();
      setSuccess('Configuración institucional guardada y aplicada.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settings || !isAdmin) return;
    setSaving(true);
    setError(null);
    try {
      await uploadCompanyLogo(settings.id, file);
      await refreshSettings();
      setSuccess('Logotipo actualizado correctamente.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
      e.target.value = '';
    }
  };

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError(null);
    try {
      const { error: updErr } = await supabase
        .from('profiles')
        .update({ notification_preferences: notifPrefs })
        .eq('id', profile.id);
      if (updErr) throw new Error(updErr.message);
      await refreshProfile();
      setSuccess('Preferencias de notificaciones guardadas.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setSaving(true);
    try {
      const { error: pwdErr } = await supabase.auth.updateUser({ password: newPassword });
      if (pwdErr) throw new Error(pwdErr.message);
      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Contraseña actualizada correctamente.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackupJson = async () => {
    if (!isAdmin) return;
    setSaving(true);
    setError(null);
    try {
      const [
        clientsRes,
        locsRes,
        projRes,
        tasksRes,
        eventsRes,
        docsRes,
        itemsRes,
        settingsRes,
      ] = await Promise.all([
        supabase.from('clients').select('*'),
        supabase.from('client_locations').select('*'),
        supabase.from('projects').select('*'),
        supabase.from('tasks').select('*'),
        supabase.from('calendar_events').select('*'),
        supabase.from('documents').select('*'),
        supabase.from('document_items').select('*'),
        supabase.from('company_settings').select('*'),
      ]);

      const backup = {
        exported_at: new Date().toISOString(),
        platform: 'ACJ',
        data: {
          company_settings: settingsRes.data ?? [],
          clients: clientsRes.data ?? [],
          client_locations: locsRes.data ?? [],
          projects: projRes.data ?? [],
          tasks: tasksRes.data ?? [],
          calendar_events: eventsRes.data ?? [],
          documents: docsRes.data ?? [],
          document_items: itemsRes.data ?? [],
        },
      };

      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ACJ_respaldo_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setSuccess('Respaldo JSON descargado correctamente.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const previewSettings: CompanySettings = {
    ...(settings as CompanySettings),
    ...(companyForm as CompanySettings),
  };

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div>
          <h1 className="acj-page-title">Configuración</h1>
          <p className="acj-page-subtitle">
            Perfil personal, identidad institucional ACJ, seguridad y respaldos
          </p>
        </div>
      </div>

      <div className="acj-tabs">
        <button
          type="button"
          className={`acj-tab ${tab === 'perfil' ? 'acj-tab-active' : ''}`}
          onClick={() => changeTab('perfil')}
        >
          <User size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} /> Perfil
        </button>
        {isAdmin && (
          <>
            <button
              type="button"
              className={`acj-tab ${tab === 'empresa' ? 'acj-tab-active' : ''}`}
              onClick={() => changeTab('empresa')}
            >
              <Building2 size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} /> Empresa
            </button>
            <button
              type="button"
              className={`acj-tab ${tab === 'apariencia' ? 'acj-tab-active' : ''}`}
              onClick={() => changeTab('apariencia')}
            >
              <Palette size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} /> Apariencia y PDF
            </button>
            <button
              type="button"
              className={`acj-tab ${tab === 'equipo' ? 'acj-tab-active' : ''}`}
              onClick={() => changeTab('equipo')}
            >
              <Users size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} /> Equipo y permisos
            </button>
          </>
        )}
        <button
          type="button"
          className={`acj-tab ${tab === 'notificaciones' ? 'acj-tab-active' : ''}`}
          onClick={() => changeTab('notificaciones')}
        >
          <Bell size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} /> Notificaciones
        </button>
        <button
          type="button"
          className={`acj-tab ${tab === 'seguridad' ? 'acj-tab-active' : ''}`}
          onClick={() => changeTab('seguridad')}
        >
          <Lock size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} /> Seguridad
        </button>
        {isAdmin && (
          <button
            type="button"
            className={`acj-tab ${tab === 'respaldos' ? 'acj-tab-active' : ''}`}
            onClick={() => changeTab('respaldos')}
          >
            <DatabaseBackup size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} /> Copias de seguridad
          </button>
        )}
      </div>

      {error && <div className="acj-alert acj-alert-error">{error}</div>}
      {success && <div className="acj-alert acj-alert-success">{success}</div>}

      {/* Perfil */}
      {tab === 'perfil' && profile && (
        <form onSubmit={handleSaveProfile} className="acj-card acj-card-padded acj-form-grid" style={{ maxWidth: 700 }}>
          <div className="acj-field">
            <label className="acj-label">Nombre completo *</label>
            <input
              type="text"
              className="acj-input"
              value={profileForm.full_name}
              onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
              required
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Correo electrónico</label>
            <input type="email" className="acj-input" value={profile.email} disabled />
          </div>
          <div className="acj-field">
            <label className="acj-label">Teléfono</label>
            <input
              type="tel"
              className="acj-input"
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Cargo / Especialidad</label>
            <input
              type="text"
              className="acj-input"
              value={profileForm.job_title}
              onChange={(e) => setProfileForm({ ...profileForm, job_title: e.target.value })}
            />
          </div>
          <div className="acj-field acj-form-full">
            <span className="acj-help-text">
              Rol asignado en ACJ: <strong>{ROLE_LABELS[profile.role]}</strong>
            </span>
          </div>
          <div className="acj-form-full">
            <button type="submit" className="acj-btn acj-btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Guardando...' : 'Guardar perfil'}
            </button>
          </div>
        </form>
      )}

      {/* Empresa */}
      {tab === 'empresa' && isAdmin && (
        <form onSubmit={handleSaveCompany} className="acj-card acj-card-padded acj-form-grid">
          <div className="acj-field">
            <label className="acj-label">Nombre comercial *</label>
            <input
              type="text"
              className="acj-input"
              value={companyForm.company_name || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, company_name: e.target.value })}
              required
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Razón social</label>
            <input
              type="text"
              className="acj-input"
              value={companyForm.legal_name || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, legal_name: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">CUIT</label>
            <input
              type="text"
              className="acj-input"
              value={companyForm.cuit || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, cuit: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Correo de contacto</label>
            <input
              type="email"
              className="acj-input"
              value={companyForm.email || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Teléfono</label>
            <input
              type="tel"
              className="acj-input"
              value={companyForm.phone || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Sitio web</label>
            <input
              type="text"
              className="acj-input"
              value={companyForm.website || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, website: e.target.value })}
            />
          </div>
          <div className="acj-field acj-form-full">
            <label className="acj-label">Dirección</label>
            <input
              type="text"
              className="acj-input"
              value={companyForm.address || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Localidad</label>
            <input
              type="text"
              className="acj-input"
              value={companyForm.city || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, city: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Provincia</label>
            <select
              className="acj-select"
              value={companyForm.province || 'Buenos Aires'}
              onChange={(e) => setCompanyForm({ ...companyForm, province: e.target.value })}
            >
              {ARGENTINA_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field">
            <label className="acj-label">Prefijo Presupuestos</label>
            <input
              type="text"
              className="acj-input"
              value={companyForm.quote_prefix || 'PRE'}
              onChange={(e) => setCompanyForm({ ...companyForm, quote_prefix: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Prefijo Reportes</label>
            <input
              type="text"
              className="acj-input"
              value={companyForm.report_prefix || 'REP'}
              onChange={(e) => setCompanyForm({ ...companyForm, report_prefix: e.target.value })}
            />
          </div>
          <div className="acj-field acj-form-full">
            <label className="acj-label">Condiciones por defecto en presupuestos</label>
            <textarea
              className="acj-textarea"
              value={companyForm.default_quote_conditions || ''}
              onChange={(e) =>
                setCompanyForm({ ...companyForm, default_quote_conditions: e.target.value })
              }
            />
          </div>
          <div className="acj-form-full">
            <button type="submit" className="acj-btn acj-btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Guardando...' : 'Guardar datos de empresa'}
            </button>
          </div>
        </form>
      )}

      {/* Apariencia y vista previa en tiempo real */}
      {tab === 'apariencia' && isAdmin && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
          <form onSubmit={handleSaveCompany} className="acj-card acj-card-padded acj-form-grid">
            <div className="acj-field acj-form-full">
              <label className="acj-label">Logotipo institucional (PNG, JPG o SVG)</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <label className="acj-btn acj-btn-secondary acj-btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={14} /> Subir nuevo logotipo
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    hidden
                    onChange={handleLogoUpload}
                    disabled={saving}
                  />
                </label>
                {companyForm.logo_storage_path && (
                  <button
                    type="button"
                    className="acj-btn acj-btn-ghost acj-btn-sm"
                    onClick={() => setCompanyForm({ ...companyForm, logo_storage_path: null })}
                  >
                    Restaurar logotipo ACJ predeterminado
                  </button>
                )}
              </div>
            </div>

            <div className="acj-field">
              <label className="acj-label">Color principal (Azul acero)</label>
              <input
                type="color"
                className="acj-input"
                style={{ height: 40, padding: 4 }}
                value={companyForm.primary_color || '#294E79'}
                onChange={(e) => setCompanyForm({ ...companyForm, primary_color: e.target.value })}
              />
            </div>

            <div className="acj-field">
              <label className="acj-label">Color secundario (Salvia)</label>
              <input
                type="color"
                className="acj-input"
                style={{ height: 40, padding: 4 }}
                value={companyForm.secondary_color || '#657B72'}
                onChange={(e) => setCompanyForm({ ...companyForm, secondary_color: e.target.value })}
              />
            </div>

            <div className="acj-field">
              <label className="acj-label">Color acento (Arena)</label>
              <input
                type="color"
                className="acj-input"
                style={{ height: 40, padding: 4 }}
                value={companyForm.accent_color || '#D5A66D'}
                onChange={(e) => setCompanyForm({ ...companyForm, accent_color: e.target.value })}
              />
            </div>

            <div className="acj-field">
              <label className="acj-label">Tipografía</label>
              <select
                className="acj-select"
                value={companyForm.font_family || 'Inter'}
                onChange={(e) => setCompanyForm({ ...companyForm, font_family: e.target.value })}
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="acj-field acj-form-full">
              <label className="acj-label">Subtítulo de encabezado en PDF</label>
              <input
                type="text"
                className="acj-input"
                value={companyForm.pdf_header_text || ''}
                onChange={(e) => setCompanyForm({ ...companyForm, pdf_header_text: e.target.value })}
              />
            </div>

            <div className="acj-field acj-form-full">
              <label className="acj-label">Texto de pie de página en PDF</label>
              <input
                type="text"
                className="acj-input"
                value={companyForm.pdf_footer_text || ''}
                onChange={(e) => setCompanyForm({ ...companyForm, pdf_footer_text: e.target.value })}
              />
            </div>

            <div className="acj-form-full">
              <button type="submit" className="acj-btn acj-btn-primary" disabled={saving}>
                <Save size={15} /> {saving ? 'Aplicando...' : 'Guardar apariencia'}
              </button>
              <p className="acj-help-text" style={{ marginTop: 8 }}>
                Los documentos históricos ya emitidos conservan su versión y apariencia original.
              </p>
            </div>
          </form>

          <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
              Vista previa en tiempo real de plantilla PDF
            </div>
            <DocumentPreview
              docNumber="PRE-2026-00001"
              docType="quote"
              title="Ejemplo de presupuesto técnico institucional"
              docDate={new Date().toISOString().slice(0, 10)}
              status="issued"
              clientName="Cliente de ejemplo S.A."
              clientAddress="Av. Corrientes 1234, CABA"
              projectName="Mantenimiento preventivo anual"
              discountType="none"
              discountValue={0}
              conditions={previewSettings.default_quote_conditions}
              observations="Vista previa en vivo de colores, tipografía, encabezado y pie."
              payload={{ work_description: 'Revisión general de tableros e instalaciones.' }}
              items={[
                {
                  item_category: 'labor',
                  description: 'Servicio técnico especializado',
                  quantity: 1,
                  unit: 'u.',
                  unit_price: 85000,
                },
              ]}
              companySettings={previewSettings}
              logoUrl={logoUrl}
            />
          </div>
        </div>
      )}

      {/* Equipo y permisos */}
      {tab === 'equipo' && isAdmin && (
        <div className="acj-card acj-card-padded">
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>Administración de usuarios y permisos</h2>
          <p style={{ fontSize: 13.5, color: 'var(--acj-graphite-muted)', marginBottom: 14 }}>
            El alta de integrantes, asignación de roles (Administrador, Coordinador, Técnico) y
            activación/desactivación de cuentas se gestiona desde el módulo Equipo.
          </p>
          <Link to="/equipo" className="acj-btn acj-btn-primary">
            Ir a administración del equipo
          </Link>
        </div>
      )}

      {/* Notificaciones */}
      {tab === 'notificaciones' && (
        <form onSubmit={handleSaveNotifications} className="acj-card acj-card-padded" style={{ maxWidth: 620 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Preferencias de notificaciones</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
            {(
              [
                ['task_assigned', 'Nuevas tareas asignadas'],
                ['task_due_soon', 'Tareas próximas a vencer'],
                ['task_overdue', 'Tareas vencidas'],
                ['status_changes', 'Cambios de estado en tareas y proyectos'],
                ['new_comments', 'Nuevos comentarios y reporte de dificultades'],
                ['project_created', 'Nuevos proyectos asignados'],
                ['quote_approved', 'Presupuestos aprobados'],
                ['upcoming_events', 'Eventos próximos en agenda'],
              ] as Array<[keyof NotificationPreferences, string]>
            ).map(([key, label]) => (
              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={Boolean(notifPrefs[key])}
                  onChange={(e) => setNotifPrefs({ ...notifPrefs, [key]: e.target.checked })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <button type="submit" className="acj-btn acj-btn-primary" disabled={saving}>
            <Save size={15} /> Guardar preferencias
          </button>
        </form>
      )}

      {/* Seguridad */}
      {tab === 'seguridad' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
          <form onSubmit={handleChangePassword} className="acj-card acj-card-padded" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Cambiar contraseña</h2>
            <div className="acj-field">
              <label className="acj-label">Nueva contraseña (mín. 8 caracteres)</label>
              <input
                type="password"
                className="acj-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div className="acj-field">
              <label className="acj-label">Confirmar nueva contraseña</label>
              <input
                type="password"
                className="acj-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="acj-btn acj-btn-primary" disabled={saving}>
              Actualizar contraseña
            </button>
          </form>

          <div className="acj-card acj-card-padded" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>
              <ShieldCheck size={17} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
              Sesiones y políticas de acceso
            </h2>
            <p style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>
              El acceso a los datos está protegido mediante Row Level Security (RLS) en PostgreSQL y
              almacenamiento privado con enlaces temporales firmados. No existe registro público de
              cuentas.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              <button
                type="button"
                className="acj-btn acj-btn-secondary"
                onClick={signOut}
              >
                Cerrar sesión actual
              </button>
              <button
                type="button"
                className="acj-btn acj-btn-danger"
                onClick={async () => {
                  await supabase.auth.signOut({ scope: 'global' });
                }}
              >
                Cerrar todas las sesiones activas
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Copias de seguridad */}
      {tab === 'respaldos' && isAdmin && (
        <div className="acj-card acj-card-padded" style={{ maxWidth: 740, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700 }}>Copias de seguridad y recuperación</h2>
          <p style={{ fontSize: 13.5, color: 'var(--acj-graphite-muted)' }}>
            Podés descargar una exportación completa en formato JSON de los registros principales
            (clientes, sucursales, proyectos, tareas, agenda, documentos e ítems). Para copias
            físicas completas de PostgreSQL y Storage, consultá la guía técnica del proyecto.
          </p>
          <div>
            <button
              type="button"
              className="acj-btn acj-btn-primary"
              onClick={handleExportBackupJson}
              disabled={saving}
            >
              <Download size={15} /> {saving ? 'Generando respaldo...' : 'Exportar respaldo JSON'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
