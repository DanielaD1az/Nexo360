import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  Users,
  AlertTriangle,
  HeartHandshake,
  X,
  RefreshCw,
  ChevronRight,
  FileSpreadsheet,
  Building2,
  FileText,
  ShieldCheck,
  ScrollText,
  UserPlus,
  LogOut,
  Menu,
  CheckCircle2,
} from 'lucide-react';
import { api } from '@services/api';
import { useAccessibility } from '@context/AccessibilityContext';
import { useAuth } from '@context/AuthContext';
import {
  SEDES_DUOC_ITEMS,
  CARRERAS_DUOC_LIST,
  DEFAULT_CAMPUS,
  normalizeStudentProfile,
  getSchoolForCareer,
} from '@utils/studentUtils';
import { AdminDashboard } from './AdminDashboard';
import { StudentDirectory } from './StudentDirectory';
import { SatMonitoring } from './SatMonitoring';
import { PaedisManagement } from './PaedisManagement';
import { AcademicCatalog } from './AcademicCatalog';
import { AuditLog } from './AuditLog';
import { OfertaAcademica } from './OfertaAcademica';
import { HelpContentManager } from './HelpContentManager';
import { AdminTeamManagement } from '@/components/admin/modules/AdminTeamManagement';
import { AcademicWeekBadge } from '@components/common/AcademicWeekBadge';
import { RegisterUserModal } from '@components/admin/RegisterUserModal';
import { Button } from '@components/ui/Button';

const STAFF_ROLES = new Set([
  'coordinador_paedis',
  'admin',
  'administrador',
  'administrativo',
  'profesor',
  'director',
  'subdirector',
]);

const isStaffOrAdministrativeRole = (role) => STAFF_ROLES.has((role || '').toLowerCase());

const ADMIN_SUB_TABS = [
  // GESTIÓN ACADÉMICA
  {
    id: 'dashboard',
    group: 'academic',
    label: 'Panel general',
    icon: LayoutGrid,
    announceMsg: 'Panel general de métricas y KPIs seleccionado.',
    roles: ['admin', 'coordinador_paedis'],
  },
  {
    id: 'sat',
    group: 'academic',
    label: 'Alerta Temprana (SAT)',
    icon: AlertTriangle,
    announceMsg: 'Sistema de Alerta Temprana (SAT) seleccionado.',
    roles: ['admin', 'coordinador_paedis'],
  },
  {
    id: 'estudiantes',
    group: 'academic',
    label: 'Estudiantes',
    icon: Users,
    announceMsg: 'Directorio de estudiantes y usuarios registrados seleccionado.',
    roles: ['admin', 'coordinador_paedis'],
  },
  {
    id: 'oferta',
    group: 'academic',
    label: 'Oferta académica',
    icon: FileSpreadsheet,
    announceMsg: 'Oferta académica y catálogo seleccionado.',
    roles: ['admin'],
  },
  {
    id: 'paedis',
    group: 'academic',
    label: 'Gestión PAEDIS',
    icon: HeartHandshake,
    announceMsg: 'Gestión PAEDIS y ajustes razonables seleccionada.',
    roles: ['coordinador_paedis'],
  },
  // ADMINISTRACIÓN
  {
    id: 'equipo',
    group: 'admin',
    label: 'Equipo y permisos',
    icon: ShieldCheck,
    announceMsg: 'Gestión de equipo administrativo y permisos.',
    roles: ['admin'],
  },
  {
    id: 'tramites',
    group: 'admin',
    label: 'Gestión de trámites',
    icon: FileText,
    announceMsg: 'Gestión editorial de trámites y contenidos seleccionada.',
    roles: ['admin', 'coordinador_paedis'],
  },
  {
    id: 'catalog',
    group: 'admin',
    label: 'Carreras y sedes',
    icon: Building2,
    announceMsg: 'Gestión de carreras y sedes seleccionada.',
    roles: ['admin'],
  },
  {
    id: 'audit',
    group: 'admin',
    label: 'Auditoría y reportes',
    icon: ScrollText,
    announceMsg: 'Bitácora de auditoría y reportes seleccionada.',
    roles: ['admin'],
  },
];

export const AdminLayout = ({ onExit, isMenuOpen, onMenuOpenChange }) => {
  const { announce, getVoiceProps } = useAccessibility();
  const { user, logout } = useAuth();
  const { subTab } = useParams();
  const navigate = useNavigate();

  const userRole = (user?.role || '').toLowerCase();
  const isAdmin = userRole === 'admin' || userRole === 'administrador';
  const isCoordinator = userRole === 'coordinador_paedis';
  const canManageAdmin = isAdmin || isCoordinator;

  const defaultSubTab = isCoordinator ? 'paedis' : 'dashboard';
  const isValidSubTab = subTab && ADMIN_SUB_TABS.some((tab) => tab.id === subTab);
  const [adminSubTab, setAdminSubTab] = useState(() => (isValidSubTab ? subTab : defaultSubTab));
  const [internalNavOpen, setInternalNavOpen] = useState(false);
  const isMobileNavOpen = isMenuOpen !== undefined ? isMenuOpen : internalNavOpen;
  const setIsMobileNavOpen = onMenuOpenChange || setInternalNavOpen;

  useEffect(() => {
    if (subTab && ADMIN_SUB_TABS.some((tab) => tab.id === subTab)) {
      setAdminSubTab(subTab);
    }
  }, [subTab]);

  useEffect(() => {
    if (!isMobileNavOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileNavOpen, setIsMobileNavOpen]);

  const [metrics, setMetrics] = useState(null);
  const [students, setStudents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFeedback, setStatusFeedback] = useState(null);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  const createCloseBtnRef = useRef(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadAdminData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [metricsRes, studentsRes] = await Promise.allSettled([
        api.getAdminMetrics(),
        api.getAdminStudents(),
      ]);
      if (!isMountedRef.current) return;
      if (metricsRes.status === 'fulfilled' && metricsRes.value?.success) {
        setMetrics(metricsRes.value.metrics);
      }
      if (
        studentsRes.status === 'fulfilled' &&
        studentsRes.value?.success &&
        Array.isArray(studentsRes.value.students)
      ) {
        setStudents(
          studentsRes.value.students.map((raw) => {
            const normalized = normalizeStudentProfile(raw);
            return { ...normalized, fullName: raw.fullName || raw.nombre || normalized.name };
          })
        );
      }
    } catch (err) {
      console.error('[AdminLayout] Error cargando datos:', err);
      if (isMountedRef.current) {
        setStatusFeedback({
          type: 'error',
          text: 'Error al conectar con la base de datos de administración.',
        });
      }
    } finally {
      if (isMountedRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData().catch((err) => {
      console.error('[AdminLayout] Error en carga inicial:', err);
    });
  }, [loadAdminData]);

  const handlePaedisStudentUpdated = useCallback((updatedRaw) => {
    if (!updatedRaw) return;
    const normalized = normalizeStudentProfile(updatedRaw);
    const updatedStudent = {
      ...normalized,
      fullName: updatedRaw.fullName || updatedRaw.nombre || normalized.name,
    };
    const updatedKey = updatedStudent.email?.toLowerCase();
    setStudents((prev) =>
      prev.map((s) =>
        (s.email || '').toLowerCase() === updatedKey ||
        (s._id && updatedStudent._id && String(s._id) === String(updatedStudent._id))
          ? updatedStudent
          : s
      )
    );
  }, []);

  const visibleTabs = useMemo(
    () =>
      ADMIN_SUB_TABS.filter(
        (tab) =>
          tab.roles.includes(userRole) ||
          (tab.roles.includes('coordinador_paedis') && isCoordinator) ||
          (tab.roles.includes('admin') && isAdmin)
      ),
    [userRole, isAdmin, isCoordinator]
  );

  const academicTabs = useMemo(
    () => visibleTabs.filter((tab) => tab.group === 'academic'),
    [visibleTabs]
  );
  const adminGroupTabs = useMemo(
    () => visibleTabs.filter((tab) => tab.group === 'admin'),
    [visibleTabs]
  );

  const activeTabMeta = useMemo(
    () => visibleTabs.find((tab) => tab.id === adminSubTab) || visibleTabs[0] || ADMIN_SUB_TABS[0],
    [visibleTabs, adminSubTab]
  );

  const criticalSatCount = useMemo(() => {
    const fromStudents = students.filter(
      (s) => !isStaffOrAdministrativeRole(s.role) && s.satEvaluation?.riskLevel === 'LEVEL_2_CRITICAL'
    ).length;
    if (fromStudents > 0) return fromStudents;
    return Number(metrics?.riskSummary?.altoRiesgo || 0);
  }, [students, metrics]);

  const handleSelectSection = useCallback(
    (tabId) => {
      const targetTab = ADMIN_SUB_TABS.find((t) => t.id === tabId);
      setAdminSubTab(tabId);
      setIsMobileNavOpen(false);
      navigate(`/panel-admin/${tabId}`);
      if (targetTab) {
        announce(targetTab.announceMsg, 'polite');
      }
    },
    [navigate, announce]
  );

  const handleOpenCreateModal = () => {
    if (!canManageAdmin) {
      announce('Acción denegada: requiere rol de Administrador o Coordinador PAEDIS.', 'assertive');
      return;
    }
    setIsCreateModalOpen(true);
    setModalError('');
  };

  const failCreateModalValidation = (errText) => {
    setModalError(errText);
    setStatusFeedback({ type: 'error', text: errText });
    announce(errText, 'assertive');
  };

  const handleCreateUser = async (payload) => {
    setModalError('');
    setIsSubmitting(true);
    try {
      const res = await api.createAdminStudent(payload);
      if (!isMountedRef.current) return;
      if (res?.success) {
        const emailStatusNote =
          res.emailSent === false
            ? ' (aviso: no se pudo confirmar el envío del correo de bienvenida)'
            : ' Se envió el correo de bienvenida con su contraseña inicial y enlace de acceso.';
        const previewUrl =
          typeof res.emailPreview === 'string'
            ? res.emailPreview
            : res.emailPreview?.resetUrl || '';
        const previewToken =
          typeof res.emailPreview === 'object' ? res.emailPreview?.resetToken || '' : '';
        setStatusFeedback({
          type: 'success',
          text: `Usuario ${payload.fullName} registrado exitosamente.${emailStatusNote}`,
          previewUrl,
          previewToken,
        });
        announce(`Usuario ${payload.fullName} registrado exitosamente.`, 'polite');
        setIsCreateModalOpen(false);
        setModalError('');
        await loadAdminData();
      } else {
        failCreateModalValidation(res?.message || 'Error al registrar usuario.');
      }
    } catch (err) {
      console.error('[AdminLayout] Error al crear usuario:', err);
      if (isMountedRef.current) {
        failCreateModalValidation(err.message || 'Error de conexión al registrar usuario.');
      }
    } finally {
      if (isMountedRef.current) setIsSubmitting(false);
    }
  };

  const handleRefresh = useCallback(() => {
    loadAdminData().catch((err) => {
      console.error('[AdminLayout] Error al refrescar datos:', err);
    });
  }, [loadAdminData]);

  const handleLogout = useCallback(() => {
    announce('Cerrando sesión del panel de administración.', 'polite');
    logout();
    navigate('/login');
  }, [announce, logout, navigate]);

  const renderSidebarNav = () => (
    <div className="flex flex-col justify-between h-full py-5 px-3.5 gap-6">
      <div className="space-y-6">
        {/* Grupo 1: GESTIÓN ACADÉMICA */}
        <div className="space-y-1.5">
          <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
            Gestión académica
          </span>
          <ul className="space-y-1" role="list">
            {academicTabs.map((tab) => {
              const TabIcon = tab.icon;
              const isActive = adminSubTab === tab.id;
              return (
                <li key={tab.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectSection(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    {...getVoiceProps(tab.label)}
                    className={`w-full min-h-[42px] px-3 py-2 rounded-lg text-sm flex items-center justify-between gap-2 text-left transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold ${
                      isActive
                        ? 'bg-[#E8F2FC] text-[#001B2E] font-bold border-l-[3px] border-[#FFB800] rounded-l-none'
                        : 'text-slate-600 hover:bg-[#F1F7FD] hover:text-[#001B2E] font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <TabIcon
                        className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#002B49]' : 'text-slate-400'}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{tab.label}</span>
                    </span>
                    {tab.id === 'sat' && criticalSatCount > 0 && (
                      <span
                        className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-bold tabular-nums shrink-0"
                        aria-label={`${criticalSatCount} casos críticos en SAT`}
                      >
                        {criticalSatCount}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Grupo 2: ADMINISTRACIÓN */}
        {adminGroupTabs.length > 0 && (
          <div className="space-y-1.5">
            <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Administración
            </span>
            <ul className="space-y-1" role="list">
              {adminGroupTabs.map((tab) => {
                const TabIcon = tab.icon;
                const isActive = adminSubTab === tab.id;
                return (
                  <li key={tab.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectSection(tab.id)}
                      aria-current={isActive ? 'page' : undefined}
                      {...getVoiceProps(tab.label)}
                      className={`w-full min-h-[42px] px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 text-left transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold ${
                        isActive
                          ? 'bg-[#E8F2FC] text-[#001B2E] font-bold border-l-[3px] border-[#FFB800] rounded-l-none'
                          : 'text-slate-600 hover:bg-[#F1F7FD] hover:text-[#001B2E] font-medium'
                      }`}
                    >
                      <TabIcon
                        className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#002B49]' : 'text-slate-400'}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Pie del sidebar: Sede actual + Cerrar sesión */}
      <div className="space-y-3 pt-4 border-t border-[#D5E2EE]">
        <div className="rounded-xl bg-[#F2F7FC] border border-[#D5E2EE] px-3.5 py-3 space-y-0.5">
          <span className="text-[11px] font-medium text-slate-500 block">Sede actual</span>
          <span className="text-sm font-bold text-[#001B2E] block">{DEFAULT_CAMPUS}</span>
          <span className="text-xs text-slate-500 block">Duoc UC</span>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          {...getVoiceProps('Cerrar sesión de Nexo360')}
          className="w-full min-h-[42px] px-3 py-2 rounded-lg text-sm font-semibold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-2.5 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Cerrar sesión</span>
        </button>

        {onExit && (
          <button
            type="button"
            onClick={onExit}
            {...getVoiceProps('Volver al Centro de Ayuda')}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-[#001B2E] text-left transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
          >
            Volver al portal estudiantil
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="-mx-4 sm:-mx-6 lg:-mx-10 min-h-[calc(100vh-84px)] nexo-clean-blue-canvas flex flex-col overflow-x-clip">
      {/* Encabezado estandarizado del Panel Admin con dimensiones idénticas a las demás secciones */}
      <section
        aria-labelledby="admin-panel-title"
        className="duoc-banner-metallic relative min-h-[248px] md:min-h-[232px] flex flex-col justify-center px-4 sm:px-6 lg:px-10 py-6 lg:py-7 text-white overflow-hidden"
      >
        <div className="nexo-hero-grid absolute inset-0 pointer-events-none" aria-hidden="true" />
        <div className="nexo-fluid-container relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-3xl min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-block w-6 h-0.5 bg-[#FFB800] shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-slate-200">
                {isAdmin ? `Administración Nexo360 — Duoc UC ${DEFAULT_CAMPUS}` : `Coordinación PAEDIS — Duoc UC ${DEFAULT_CAMPUS}`}
              </span>
              <AcademicWeekBadge className="nexo-glass-on-dark !text-white [&_svg]:!text-[#FFB800] [&_span]:!text-white" />
            </div>
            <h1 id="admin-panel-title" className="nexo-fluid-banner-title font-extrabold tracking-tight text-white leading-tight">
              Panel de Administración Nexo360
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 max-w-2xl leading-relaxed font-normal">
              Supervisión de matrícula, seguimiento temprano de asistencia (regla 70% RI) y gestión institucional para Duoc UC — {DEFAULT_CAMPUS}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRefresh}
              disabled={isLoading}
              aria-label="Actualizar datos de la base de datos"
              {...getVoiceProps('Refrescar datos del panel de administración')}
              className="nexo-glass-on-dark min-h-[42px] px-4 py-2 font-semibold text-xs hover:!bg-white/15 !text-white rounded-xl"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
              <span>Refrescar</span>
            </Button>
            <Button
              variant={canManageAdmin ? 'amber' : 'secondary'}
              size="sm"
              onClick={handleOpenCreateModal}
              disabled={!canManageAdmin}
              aria-disabled={!canManageAdmin}
              {...getVoiceProps('Registrar nuevo estudiante o usuario en Nexo360')}
              title={
                !canManageAdmin
                  ? 'Acción restringida: requiere rol de Administrador o Coordinador PAEDIS'
                  : 'Registrar nuevo estudiante o usuario'
              }
              className="min-h-[42px] px-4 py-2 font-bold text-xs sm:text-sm rounded-xl"
            >
              <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Registrar usuario</span>
            </Button>
          </div>
        </div>
      </section>

      <div className="flex-1 flex flex-col md:flex-row border-t border-[#D5E2EE] min-w-0">
      {/* Drawer de navegación admin (solo móvil < md) renderizado en portal sobre UnifiedNavbar (z-[70]) */}
      {isMobileNavOpen && typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 top-0 z-[70] md:hidden flex"
            role="dialog"
            aria-modal="true"
            aria-label="Navegación del Panel de Administración"
          >
            <div
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
              onClick={() => setIsMobileNavOpen(false)}
              aria-hidden="true"
            />
            <aside
              id="admin-mobile-sidebar"
              className="relative z-10 w-72 max-w-[85vw] h-full bg-white border-r border-[#CBDCEB] shadow-2xl overflow-y-auto"
            >
              <div className="sticky top-0 z-10 bg-[#F5F9FF] flex items-center justify-between px-4 py-3.5 border-b border-[#D5E2EE]">
                <span className="text-sm font-bold text-[#001B2E]">
                  {isAdmin ? 'Panel Administración' : 'Panel PAEDIS'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsMobileNavOpen(false)}
                  className="min-h-[44px] min-w-[44px] rounded-lg text-slate-700 hover:bg-[#EAF2FA] hover:text-[#001B2E] inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB800]"
                  aria-label="Cerrar menú de administración"
                >
                  <X className="w-5 h-5 shrink-0" aria-hidden="true" />
                </button>
              </div>
              {renderSidebarNav()}
            </aside>
          </div>,
          document.body
        )}

      {/* Sidebar fijo en tablet y escritorio (>= md) */}
      <aside
        aria-label="Secciones del Panel de Administración"
        className="hidden md:block w-56 xl:w-64 shrink-0 nexo-glass-sidebar border-r"
      >
        <div className="sticky top-[76px] max-h-[calc(100vh-76px)] overflow-y-auto">
          {renderSidebarNav()}
        </div>
      </aside>

      {/* Área principal de contenido */}
      <div className="flex-1 min-w-0 px-4 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-5">
        {/* Barra superior con Breadcrumb */}
        <div className="nexo-glass-bar rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Ruta de navegación" className="flex items-center gap-1.5 text-xs font-medium text-slate-500 min-w-0">
            {adminSubTab !== 'dashboard' ? (
              <button
                type="button"
                onClick={() => handleSelectSection('dashboard')}
                className="hover:text-[#001B2E] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold rounded px-1"
              >
                Panel general
              </button>
            ) : (
              <span className="font-semibold text-[#001B2E]">Panel general</span>
            )}
            {adminSubTab !== 'dashboard' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span className="font-semibold text-[#001B2E] truncate">{activeTabMeta.label}</span>
              </>
            )}
          </nav>
        </div>

        {/* Feedback Alert */}
        {statusFeedback && (
          <div
            role="status"
            aria-live="polite"
            {...getVoiceProps(statusFeedback.text)}
            className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold ${
              statusFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-rose-50 border-rose-200 text-rose-950'
            }`}
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              {statusFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
              )}
              <span>{statusFeedback.text}</span>
              {statusFeedback.previewUrl && (
                <a
                  href={statusFeedback.previewUrl}
                  className="underline font-bold text-[#001B2E] hover:text-[#002B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold rounded px-1"
                >
                  Abrir enlace de activación (dev)
                </a>
              )}
              {statusFeedback.previewToken && (
                <code className="px-2 py-0.5 rounded bg-white border border-emerald-300 text-[11px] font-mono text-[#001B2E]">
                  Token dev: {statusFeedback.previewToken}
                </code>
              )}
            </div>
            <button
              type="button"
              onClick={() => setStatusFeedback(null)}
              {...getVoiceProps('Cerrar notificación')}
              className="text-slate-500 hover:text-slate-900 p-1.5 rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
              aria-label="Cerrar notificación"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Render Sub-tab Content */}
        <div className="min-w-0">
          {adminSubTab === 'dashboard' && (
            <AdminDashboard
              metrics={metrics}
              isLoading={isLoading}
              onRefresh={handleRefresh}
              isCoordinator={!isAdmin}
              isAdmin={isAdmin}
              getVoiceProps={getVoiceProps}
              announce={announce}
            />
          )}
          {adminSubTab === 'estudiantes' && (
            <StudentDirectory
              students={students}
              metrics={metrics}
              isLoading={isLoading}
              onRefresh={handleRefresh}
              isCoordinator={!isAdmin}
              isAdmin={isAdmin}
              getVoiceProps={getVoiceProps}
              announce={announce}
            />
          )}
          {adminSubTab === 'equipo' && isAdmin && (
            <AdminTeamManagement
              students={students}
              metrics={metrics}
              isLoading={isLoading}
              onRefresh={handleRefresh}
              isAdmin={isAdmin}
              getVoiceProps={getVoiceProps}
              announce={announce}
            />
          )}
          {adminSubTab === 'sat' && <SatMonitoring announce={announce} />}
          {adminSubTab === 'paedis' && (
            <PaedisManagement
              students={students}
              onStudentUpdated={handlePaedisStudentUpdated}
              announce={announce}
            />
          )}
          {adminSubTab === 'oferta' && (
            <OfertaAcademica
              isAdmin={isAdmin}
              isCoordinator={!isAdmin}
              getVoiceProps={getVoiceProps}
              announce={announce}
            />
          )}
          {adminSubTab === 'tramites' && (
            <HelpContentManager
              isAdmin={isAdmin}
              isCoordinator={!isAdmin}
              getVoiceProps={getVoiceProps}
              announce={announce}
            />
          )}
          {adminSubTab === 'catalog' && (
            <AcademicCatalog
              isAdmin={isAdmin}
              isCoordinator={!isAdmin}
              getVoiceProps={getVoiceProps}
              announce={announce}
            />
          )}
          {adminSubTab === 'audit' && isAdmin && (
            <AuditLog isAdmin={isAdmin} getVoiceProps={getVoiceProps} announce={announce} />
          )}
        </div>
      </div>
      </div>

      {/* Modal de Registro de Usuario */}
      <RegisterUserModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setModalError('');
        }}
        closeBtnRef={createCloseBtnRef}
        sortedCareers={CARRERAS_DUOC_LIST.map((name, idx) => ({
          id: `career-${idx}`,
          name,
          school: getSchoolForCareer(name),
        }))}
        sortedSedes={SEDES_DUOC_ITEMS.map((s, idx) => ({
          id: `sede-${idx}`,
          name: s.name,
          region: s.region,
          city: s.city,
        }))}
        isAdmin={isAdmin}
        isCoordinator={!isAdmin}
        defaultCampus={DEFAULT_CAMPUS}
        isSubmitting={isSubmitting}
        serverError={modalError}
        onSubmitUser={handleCreateUser}
      />
    </div>
  );
};

export default AdminLayout;
