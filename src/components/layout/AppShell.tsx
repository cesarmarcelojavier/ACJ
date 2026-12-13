import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  FileText,
  Info,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Settings,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useCompany } from '@/contexts/CompanyContext';
import { ROLE_LABELS } from '@/config/constants';
import { APP_VERSION, CHANGELOG_ENTRIES } from '@/config/changelog';
import { fetchUnreadCount } from '@/services/notificationsService';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Modal } from '@/components/ui/Modal';
import styles from './AppShell.module.css';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
  badge?: number;
}

export const AppShell: React.FC = () => {
  const { profile, signOut } = useAuth();
  const { settings, logoUrl } = useCompany();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [changelogOpen, setChangelogOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    const loadUnread = () => {
      fetchUnreadCount(profile.id).then((count) => {
        if (active) setUnreadCount(count);
      });
    };
    loadUnread();
    const interval = window.setInterval(loadUnread, 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [profile, location.pathname]);

  const navItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/agenda', label: 'Agenda', icon: CalendarDays },
    { to: '/clientes', label: 'Clientes', icon: Building2 },
    { to: '/proyectos', label: 'Proyectos y tareas', icon: Briefcase },
    { to: '/documentacion', label: 'Documentación', icon: FileText },
    { to: '/boveda', label: 'Bóveda Segura', icon: Lock },
    { to: '/notificaciones', label: 'Notificaciones', icon: Bell, badge: unreadCount },
    { to: '/equipo', label: 'Equipo', icon: Users },
    { to: '/configuracion', label: 'Configuración', icon: Settings },
  ];

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const renderSidebarContent = () => (
    <>
      <div className={styles.brandHeader}>
        <BrandLogo
          logoUrl={logoUrl}
          companyName={settings?.company_name || 'ACJ'}
          primaryColor={settings?.primary_color || '#294E79'}
          accentColor={settings?.accent_color || '#D5A66D'}
          size="md"
        />
      </div>

      <nav className={styles.navList} aria-label="Navegación principal">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
              }
            >
              <Icon size={18} />
              <span className={styles.navLabel}>{item.label}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className={styles.badgeCount}>{item.badge > 99 ? '99+' : item.badge}</span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className={styles.userFooter}>
        <div className={styles.userCard}>
          <div className={styles.userAvatar}>
            {profile?.full_name?.slice(0, 2).toUpperCase() || 'AC'}
          </div>
          <div className={styles.userMeta}>
            <div className={styles.userName}>{profile?.full_name}</div>
            <div className={styles.userRole}>
              {profile ? ROLE_LABELS[profile.role] : 'Usuario'}
            </div>
          </div>
        </div>

        <div className={styles.userActions}>
          <button
            type="button"
            className="acj-btn acj-btn-secondary acj-btn-sm"
            style={{ flex: 1 }}
            onClick={() => navigate('/configuracion?tab=perfil')}
          >
            <UserCog size={14} />
            Mi perfil
          </button>
          <button
            type="button"
            className="acj-btn acj-btn-ghost acj-btn-sm"
            onClick={handleSignOut}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut size={15} />
          </button>
        </div>

        <div className={styles.versionRow}>
          <button
            type="button"
            className={styles.versionBtn}
            onClick={() => setChangelogOpen(true)}
            title="Ver novedades y mejoras del sistema"
          >
            <span className={styles.versionLabel}>
              <Info size={13} />
              <span>Versión {APP_VERSION}</span>
            </span>
            <span className={styles.versionTag}>Novedades</span>
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className={styles.shell}>
      {/* Desktop Sidebar */}
      <aside className={styles.sidebar}>{renderSidebarContent()}</aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className={styles.drawerOverlay} onClick={() => setMobileMenuOpen(false)}>
          <aside className={styles.drawer} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={styles.drawerClose}
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Cerrar menú"
            >
              <X size={20} />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className={styles.mainWrapper}>
        <header className={styles.mobileHeader}>
          <button
            type="button"
            className="acj-btn acj-btn-ghost acj-btn-sm"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menú"
          >
            <Menu size={20} />
          </button>
          <BrandLogo
            logoUrl={logoUrl}
            companyName={settings?.company_name || 'ACJ'}
            primaryColor={settings?.primary_color || '#294E79'}
            accentColor={settings?.accent_color || '#D5A66D'}
            size="sm"
          />
          <button
            type="button"
            className={styles.mobileBell}
            onClick={() => navigate('/notificaciones')}
            aria-label="Notificaciones"
          >
            <Bell size={19} />
            {unreadCount > 0 && (
              <span className={styles.mobileBellDot}>{unreadCount > 9 ? '9+' : unreadCount}</span>
            )}
          </button>
        </header>

        <main className={styles.content}>
          <Outlet />
        </main>

        {/* Mobile Bottom Quick Nav */}
        <nav className={styles.bottomNav} aria-label="Acceso rápido móvil">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `${styles.bottomLink} ${isActive ? styles.bottomLinkActive : ''}`
            }
          >
            <LayoutDashboard size={19} />
            <span>Inicio</span>
          </NavLink>
          <NavLink
            to="/agenda"
            className={({ isActive }) =>
              `${styles.bottomLink} ${isActive ? styles.bottomLinkActive : ''}`
            }
          >
            <CalendarDays size={19} />
            <span>Agenda</span>
          </NavLink>
          <NavLink
            to="/proyectos"
            className={({ isActive }) =>
              `${styles.bottomLink} ${isActive ? styles.bottomLinkActive : ''}`
            }
          >
            <Briefcase size={19} />
            <span>Proyectos</span>
          </NavLink>
          <NavLink
            to="/documentacion"
            className={({ isActive }) =>
              `${styles.bottomLink} ${isActive ? styles.bottomLinkActive : ''}`
            }
          >
            <FileText size={19} />
            <span>Docs</span>
          </NavLink>
          <NavLink
            to="/clientes"
            className={({ isActive }) =>
              `${styles.bottomLink} ${isActive ? styles.bottomLinkActive : ''}`
            }
          >
            <Building2 size={19} />
            <span>Clientes</span>
          </NavLink>
        </nav>
      </div>

      <Modal
        open={changelogOpen}
        title="Historial de versiones"
        subtitle={`Plataforma ACJ · Versión actual ${APP_VERSION}`}
        onClose={() => setChangelogOpen(false)}
        maxWidth={560}
        footer={
          <button
            type="button"
            className="acj-btn acj-btn-primary acj-btn-sm"
            onClick={() => setChangelogOpen(false)}
          >
            Cerrar
          </button>
        }
      >
        <div className={styles.changelogList}>
          {CHANGELOG_ENTRIES.map((entry) => (
            <section key={entry.version} className={styles.changelogEntry}>
              <div className={styles.changelogHeader}>
                <span className={styles.changelogVersionBadge}>
                  Versión {entry.version}
                </span>
                <span className={styles.changelogDate}>{entry.date}</span>
              </div>
              <h4 className={styles.changelogTitle}>{entry.title}</h4>
              <ul className={styles.changelogItems}>
                {entry.changes.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Modal>
    </div>
  );
};
