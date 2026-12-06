import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Edit3, Shield, UserCheck, UserPlus, UserX, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { ActivityLog, PermissionsOverride, Profile, UserRole } from '@/types/database';
import { ROLE_LABELS } from '@/config/constants';
import { fetchRecentActivity } from '@/services/activityService';
import {
  adminCreateOrInviteUser,
  fetchTeamMembers,
  updateMemberRoleAndPermissions,
} from '@/services/teamService';
import { formatDateTimeAR } from '@/utils/date';
import { isValidEmail } from '@/utils/validators';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';

export const TeamPage: React.FC = () => {
  const { profile, isAdmin, isManager } = useAuth();
  const [members, setMembers] = useState<Profile[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [inviteForm, setInviteForm] = useState({
    mode: 'create_user' as 'create_user' | 'invite_user',
    full_name: '',
    email: '',
    password: '',
    phone: '',
    job_title: '',
    role: 'technician' as UserRole,
  });

  const [editMember, setEditMember] = useState<Profile | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('technician');
  const [editTitle, setEditTitle] = useState('');
  const [editPerms, setEditPerms] = useState<PermissionsOverride>({
    can_create_reports: true,
    can_view_all_clients: false,
    can_view_quotes: false,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mData, aData] = await Promise.all([
        fetchTeamMembers(),
        isManager ? fetchRecentActivity(20) : Promise.resolve([]),
      ]);
      setMembers(mData);
      setActivities(aData);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [isManager]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    if (!inviteForm.full_name.trim()) {
      setFormError('El nombre completo es obligatorio.');
      return;
    }
    if (!isValidEmail(inviteForm.email)) {
      setFormError('Ingresá un correo electrónico válido.');
      return;
    }
    if (inviteForm.mode === 'create_user' && inviteForm.password.length < 8) {
      setFormError('La contraseña inicial debe tener al menos 8 caracteres.');
      return;
    }

    setSaving(true);
    try {
      await adminCreateOrInviteUser({
        action: inviteForm.mode,
        email: inviteForm.email.trim(),
        password: inviteForm.mode === 'create_user' ? inviteForm.password : undefined,
        full_name: inviteForm.full_name.trim(),
        phone: inviteForm.phone.trim() || undefined,
        job_title: inviteForm.job_title.trim() || undefined,
        role: inviteForm.role,
      });
      setInviteOpen(false);
      setSuccessMsg(`Se dio de alta a ${inviteForm.full_name.trim()}.`);
      await loadAll();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const openEditMember = (m: Profile) => {
    setEditMember(m);
    setEditRole(m.role);
    setEditTitle(m.job_title || '');
    setEditPerms({
      can_create_reports: m.permissions_override?.can_create_reports ?? true,
      can_view_all_clients: m.permissions_override?.can_view_all_clients ?? false,
      can_view_quotes: m.permissions_override?.can_view_quotes ?? false,
    });
  };

  const handleSavePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMember || !profile) return;
    setSaving(true);
    setError(null);
    try {
      await updateMemberRoleAndPermissions(
        editMember.id,
        {
          role: editRole,
          job_title: editTitle.trim() || null,
          permissions_override: editPerms,
        },
        profile.id
      );
      setEditMember(null);
      setSuccessMsg(`Permisos de ${editMember.full_name} actualizados.`);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (m: Profile) => {
    setSaving(true);
    setError(null);
    try {
      await adminCreateOrInviteUser({
        action: 'set_active',
        user_id: m.id,
        is_active: !m.is_active,
      });
      setSuccessMsg(
        `${m.full_name} fue ${!m.is_active ? 'activado' : 'desactivado'} correctamente.`
      );
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div>
          <h1 className="acj-page-title">Equipo</h1>
          <p className="acj-page-subtitle">
            Integrantes habilitados, roles operativos y control de permisos
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            className="acj-btn acj-btn-primary"
            onClick={() => {
              setFormError(null);
              setInviteForm({
                mode: 'create_user',
                full_name: '',
                email: '',
                password: '',
                phone: '',
                job_title: '',
                role: 'technician',
              });
              setInviteOpen(true);
            }}
          >
            <UserPlus size={16} /> Agregar integrante
          </button>
        )}
      </div>

      {error && <div className="acj-alert acj-alert-error">{error}</div>}
      {successMsg && <div className="acj-alert acj-alert-success">{successMsg}</div>}

      {/* Referencia de roles */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          gap: 12,
        }}
      >
        <div className="acj-card acj-card-padded">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 4 }}>
            <Shield size={16} color="var(--acj-primary)" /> Administrador
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--acj-graphite-muted)' }}>
            Acceso completo a configuración, usuarios, permisos, clientes, proyectos, agenda y documentos.
          </p>
        </div>
        <div className="acj-card acj-card-padded">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 4 }}>
            <Users size={16} color="var(--acj-sage)" /> Coordinador
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--acj-graphite-muted)' }}>
            Gestión de clientes, proyectos, agenda, asignación de tareas, documentación y seguimiento.
          </p>
        </div>
        <div className="acj-card acj-card-padded">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 4 }}>
            <UserCheck size={16} color="var(--acj-sand)" /> Técnico
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--acj-graphite-muted)' }}>
            Consulta de tareas asignadas y agenda autorizada, comentarios, fotos y reportes según permisos.
          </p>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Cargando equipo..." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {members.map((m) => (
            <div
              key={m.id}
              className="acj-card"
              style={{
                padding: 16,
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                opacity: m.is_active ? 1 : 0.65,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 15 }}>{m.full_name}</strong>
                  <span className="acj-badge acj-badge-primary">{ROLE_LABELS[m.role]}</span>
                  <span className={`acj-badge ${m.is_active ? 'acj-badge-success' : 'acj-badge-danger'}`}>
                    {m.is_active ? 'Activo' : 'Desactivado'}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--acj-graphite-muted)', marginTop: 3 }}>
                  {m.email}
                  {m.job_title ? ` · ${m.job_title}` : ''}
                  {m.phone ? ` · ${m.phone}` : ''}
                </div>
                {m.last_sign_in_at && (
                  <div style={{ fontSize: 11.5, color: 'var(--acj-graphite-muted)', marginTop: 2 }}>
                    Último acceso: {formatDateTimeAR(m.last_sign_in_at)}
                  </div>
                )}
              </div>

              {isAdmin && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="acj-btn acj-btn-secondary acj-btn-sm"
                    onClick={() => openEditMember(m)}
                    disabled={saving}
                  >
                    <Edit3 size={14} /> Rol y permisos
                  </button>
                  {m.id !== profile?.id && (
                    <button
                      type="button"
                      className="acj-btn acj-btn-ghost acj-btn-sm"
                      style={{ color: m.is_active ? 'var(--acj-danger)' : 'var(--acj-success)' }}
                      onClick={() => handleToggleActive(m)}
                      disabled={saving}
                    >
                      {m.is_active ? (
                        <>
                          <UserX size={14} /> Desactivar
                        </>
                      ) : (
                        <>
                          <UserCheck size={14} /> Activar
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Actividad del equipo (Admin / Coordinador) */}
      {isManager && activities.length > 0 && (
        <section className="acj-card acj-card-padded">
          <h2 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 12 }}>
            <Activity size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
            Registro de actividad del equipo
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {activities.map((a) => (
              <div
                key={a.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                  fontSize: 12.5,
                  padding: '6px 0',
                  borderBottom: '1px solid var(--acj-border)',
                }}
              >
                <span>
                  <strong>{a.actor?.full_name ?? 'Sistema'}</strong> {a.summary}
                </span>
                <span style={{ color: 'var(--acj-graphite-muted)', whiteSpace: 'nowrap' }}>
                  {formatDateTimeAR(a.created_at)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Modal Alta de Usuario */}
      <Modal
        open={inviteOpen}
        title="Agregar integrante al equipo"
        subtitle="Solo el administrador puede habilitar nuevas cuentas en ACJ."
        onClose={() => setInviteOpen(false)}
        footer={
          <>
            <button type="button" className="acj-btn acj-btn-secondary" onClick={() => setInviteOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="invite-user-form" className="acj-btn acj-btn-primary" disabled={saving}>
              {saving ? 'Procesando...' : 'Crear integrante'}
            </button>
          </>
        }
      >
        <form id="invite-user-form" onSubmit={handleInviteSubmit} className="acj-form-grid">
          {formError && <div className="acj-alert acj-alert-error acj-form-full">{formError}</div>}

          <div className="acj-field acj-form-full">
            <label className="acj-label">Modalidad de alta</label>
            <select
              className="acj-select"
              value={inviteForm.mode}
              onChange={(e) =>
                setInviteForm({
                  ...inviteForm,
                  mode: e.target.value as 'create_user' | 'invite_user',
                })
              }
            >
              <option value="create_user">Crear cuenta con contraseña inicial</option>
              <option value="invite_user">Enviar invitación por correo electrónico</option>
            </select>
          </div>

          <div className="acj-field">
            <label className="acj-label">Nombre completo *</label>
            <input
              type="text"
              className="acj-input"
              value={inviteForm.full_name}
              onChange={(e) => setInviteForm({ ...inviteForm, full_name: e.target.value })}
              required
            />
          </div>

          <div className="acj-field">
            <label className="acj-label">Correo electrónico *</label>
            <input
              type="email"
              className="acj-input"
              value={inviteForm.email}
              onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
              required
            />
          </div>

          {inviteForm.mode === 'create_user' && (
            <div className="acj-field acj-form-full">
              <label className="acj-label">Contraseña temporal (mín. 8 caracteres) *</label>
              <input
                type="password"
                className="acj-input"
                value={inviteForm.password}
                onChange={(e) => setInviteForm({ ...inviteForm, password: e.target.value })}
                required
              />
            </div>
          )}

          <div className="acj-field">
            <label className="acj-label">Rol *</label>
            <select
              className="acj-select"
              value={inviteForm.role}
              onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value as UserRole })}
            >
              <option value="technician">Técnico</option>
              <option value="coordinator">Coordinador</option>
              <option value="admin">Administrador</option>
            </select>
          </div>

          <div className="acj-field">
            <label className="acj-label">Cargo / Especialidad</label>
            <input
              type="text"
              className="acj-input"
              value={inviteForm.job_title}
              onChange={(e) => setInviteForm({ ...inviteForm, job_title: e.target.value })}
            />
          </div>

          <div className="acj-field acj-form-full">
            <label className="acj-label">Teléfono</label>
            <input
              type="tel"
              className="acj-input"
              value={inviteForm.phone}
              onChange={(e) => setInviteForm({ ...inviteForm, phone: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Modal Rol y Permisos */}
      <Modal
        open={Boolean(editMember)}
        title={`Permisos de ${editMember?.full_name ?? ''}`}
        onClose={() => setEditMember(null)}
        footer={
          <>
            <button type="button" className="acj-btn acj-btn-secondary" onClick={() => setEditMember(null)}>
              Cancelar
            </button>
            <button type="submit" form="edit-perms-form" className="acj-btn acj-btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </>
        }
      >
        <form id="edit-perms-form" onSubmit={handleSavePermissions} className="acj-form-grid">
          <div className="acj-field">
            <label className="acj-label">Rol del usuario</label>
            <select
              className="acj-select"
              value={editRole}
              onChange={(e) => setEditRole(e.target.value as UserRole)}
            >
              <option value="technician">Técnico</option>
              <option value="coordinator">Coordinador</option>
              <option value="admin">Administrador</option>
            </select>
          </div>

          <div className="acj-field">
            <label className="acj-label">Cargo / Puesto</label>
            <input
              type="text"
              className="acj-input"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
          </div>

          {editRole === 'technician' && (
            <div className="acj-field acj-form-full">
              <label className="acj-label">Permisos específicos de técnico (aplicados en RLS)</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(editPerms.can_create_reports)}
                    onChange={(e) =>
                      setEditPerms({ ...editPerms, can_create_reports: e.target.checked })
                    }
                  />
                  <span>Puede elaborar reportes de trabajo en proyectos asignados</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(editPerms.can_view_all_clients)}
                    onChange={(e) =>
                      setEditPerms({ ...editPerms, can_view_all_clients: e.target.checked })
                    }
                  />
                  <span>Puede consultar el listado completo de clientes</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(editPerms.can_view_quotes)}
                    onChange={(e) =>
                      setEditPerms({ ...editPerms, can_view_quotes: e.target.checked })
                    }
                  />
                  <span>Puede visualizar presupuestos de sus proyectos</span>
                </label>
              </div>
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
};
