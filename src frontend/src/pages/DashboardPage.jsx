import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import { useLocation, useNavigate, useParams, Navigate } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useAccessibility } from '../context/AccessibilityContext';
import {
  INTENT_SHORTCUTS,
  PROMOTED_ARTICLES,
  DUOC_ONLINE_HELP_CENTER,
} from '../data/duocModulesData';
import { DEFAULT_CAMPUS, getStudentDisplayName } from '../utils/studentUtils';
import { PURPOSE_GROUPS, analyzeDashboardSearch } from '../utils/dashboardSearchUtils';
import { lazyLoad } from '../utils/lazyLoad';
import { runViewTransition } from '../utils/viewTransition';
import { ModuleCard } from '../components/dashboard/ModuleCard';
import { ModuleModal } from '../components/dashboard/ModuleModal';
import { SearchBar, QuickTopicsDock } from '../components/dashboard/SearchBar';
import { AcademicMonthCalendar } from '../components/dashboard/AcademicMonthCalendar';
import { UnifiedNavbar, TAB_ROUTE_MAP, resolveTabFromPath } from '../components/common/UnifiedNavbar';
import { AccessibilityBar } from '../components/common/AccessibilityBar';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import {
  HelpCircle,
  CheckSquare,
  ChevronDown,
  Laptop,
  Calendar,
  ArrowRight,
  HeartHandshake,
  CreditCard,
  Award,
  BookOpen,
  ShieldAlert,
  Compass,
  FileText,
  Layers,
  Package,
  Globe,
  Phone,
  Mail,
} from 'lucide-react';

// Vistas complementarias con Code-Splitting (React.lazy)
const BibliotecaView = lazyLoad(
  () => import('../components/views/BibliotecaView'),
  'BibliotecaView'
);
const ServiciosDigitalesTicketsView = lazyLoad(
  () => import('../components/views/ServiciosDigitalesTicketsView'),
  'ServiciosDigitalesTicketsView'
);
const PerfilView = lazyLoad(
  () => import('../components/views/PerfilView'),
  'PerfilView'
);
const VivoDuocSummaryView = lazyLoad(
  () => import('../components/views/VivoDuocSummaryView'),
  'VivoDuocSummaryView'
);
const TomaRamosSimulator = lazyLoad(
  () => import('../components/simulation/TomaRamosSimulator'),
  'TomaRamosSimulator'
);
const AdminLayout = lazyLoad(
  () => import('../components/admin/modules/AdminLayout'),
  'AdminLayout'
);

const INTENT_ICON_MAP = {
  CheckSquare,
  HeartHandshake,
  Calendar,
  Laptop,
  CreditCard,
  Award,
  BookOpen,
  ShieldAlert,
  FileText,
};

const OFFICIAL_DUOC_FAQS = [
  [
    '¿Qué es el Programa PAEDIS, qué requisitos pide y qué apoyos entrega?',
    'El Programa de Acompañamiento a Estudiantes en situación de Discapacidad (PAEDIS) promueve la inclusión y equidad en tu trayectoria académica. Para ingresar debes ser estudiante matriculado y presentar tu Credencial de Discapacidad (RND/COMPIN) o certificado médico especialista. Entrega una Ficha de Ajustes Razonables para tus docentes, adecuaciones en evaluaciones y acompañamiento psicoeducativo.',
    'beneficios-estudiantiles',
    'paedis-discapacidad',
    'https://centroayuda.duoc.cl/hc/es-419/articles/34877482210189--Qu%C3%A9-es-el-Programa-de-Acompa%C3%B1amiento-Estudiantes-con-Discapacidad-PAEDIS',
  ],
  [
    '¿Cómo justifico una inasistencia a evaluación y qué hago si estoy en riesgo de RI (70%)?',
    'El mínimo de asistencia en Duoc UC es 70%. Si faltaste a una evaluación por motivos médicos o fuerza mayor, tienes plazo para presentar tu certificado en Experiencia Vivo > Solicitudes. Si una condición de salud o laboral te pone en riesgo de Reprobación por Inasistencia (RI) o crees que tu RI es incorrecto, puedes ingresar una solicitud de apelación documentada.',
    'vida-academica',
    'asistencias-inasistencias',
    'https://centroayuda.duoc.cl/hc/es-419/articles/45628967424525--Qu%C3%A9-puedo-hacer-si-una-situaci%C3%B3n-de-salud-o-laboral-afecta-mi-asistencia-y-me-pone-en-riesgo-de-Reprobaci%C3%B3n-por-Inasistencia-RI',
  ],
  [
    'Soy estudiante cuidador/a (Ley N° 21.790): ¿cómo me acredito y qué flexibilidad tengo?',
    'La Ley N° 21.790 garantiza apoyos y flexibilidad académica a estudiantes que cuidan a personas con discapacidad, dependencia severa o niños/as. Acreditando tu condición en Duoc UC - Sede Alameda accedes a justificación de inasistencias por labores de cuidado, reprogramación de evaluaciones e inscripción prioritaria.',
    'beneficios-estudiantiles',
    'apoyo-estudiantes-cuidadores',
    'https://centroayuda.duoc.cl/hc/es-419/articles/44621145254669-Ley-N-21-790-Apoyo-para-estudiantes-cuidadores',
  ],
  [
    '¿Debo pagar matrícula si tengo Gratuidad o CAE y cómo firmo el Contrato de Continuidad?',
    'Si tienes Gratuidad asignada, estás exento del pago de matrícula y arancel durante la duración formal de la carrera. Si estás en 3° semestre o superior, recuerda firmar tu Contrato de Continuidad en el portal de finanzas para habilitar tu inscripción de asignaturas.',
    'vida-academica',
    'continuidad-estudios-contrato',
    'https://centroayuda.duoc.cl/hc/es-419/articles/30497397424141--D%C3%B3nde-puedo-firmar-mi-Contrato-de-Continuidad',
  ],
  [
    '¿Dónde consulto el Calendario Académico 2026 oficial (fechas de clases, exámenes y feriados)?',
    'El Calendario Académico 2026 de Duoc UC establece las fechas de matrícula ordinaria y extraordinaria, inicio y término de semestres, períodos de inscripción y modificación de asignaturas, evaluaciones parciales, semanas de exámenes y feriados institucionales.',
    'vida-academica',
    'calendario-academico-2026',
    'https://centroayuda.duoc.cl/hc/es-419/articles/33719813119245-Calendario-acad%C3%A9mico-2026',
  ],
  [
    '¿Cómo activo MFA (Verificación en dos pasos), cambio mi clave o accedo a AVA y WiFi?',
    'Con tu cuenta @duocuc.cl accedes a AVA Blackboard, Correo, WiFi de Sede Alameda y Microsoft 365 gratuito. La verificación en dos pasos (MFA) se configura con Microsoft Authenticator; si cambiaste de teléfono o bloqueaste tu clave, puedes autogestionarla o abrir un ticket en Servicios Digitales.',
    'servicios-digitales',
    'seguridad-autenticacion-mfa-clave',
    'https://centroayuda.duoc.cl/hc/es-419/articles/35999617868813-MFA-Verificaci%C3%B3n-en-dos-pasos',
  ],
].map(([q, a, categoryId, submoduleId, articleUrl]) => ({
  q,
  a,
  categoryId,
  submoduleId,
  articleUrl,
}));

export const PATH_TO_TAB = {
  '/centro-de-ayuda': 'centro-ayuda',
  '/toma-ramos': 'toma-ramos',
  '/simulador': 'toma-ramos',
  '/simulador-toma-ramos': 'toma-ramos',
  '/biblioteca': 'biblioteca',
  '/vivo-duoc': 'vivo-duoc',
  '/soporte': 'tickets',
  '/tickets': 'tickets',
  '/perfil': 'perfil',
  '/panel-admin': 'admin-panel',
  '/admin-panel': 'admin-panel',
  '/admin': 'admin-panel',
};

export const TAB_TO_PATH = TAB_ROUTE_MAP;

export const resolveTabFromPathname = (pathname = '') => {
  return resolveTabFromPath(pathname) || 'centro-ayuda';
};

function IntentPortalBanner({ tag, title, description, children, getVoiceProps }) {
  return (
    <div className="p-5 sm:p-6 bg-neutral-50/80 border border-neutral-200 rounded-2xl shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-navy text-white">
          {tag}
        </span>
        <h3
          {...getVoiceProps(title)}
          className="text-base sm:text-lg font-bold text-neutral-900"
        >
          {title}
        </h3>
        <p className="text-xs sm:text-sm text-neutral-600 max-w-xl font-normal">
          {description}
        </p>
      </div>
      {children}
    </div>
  );
}

export const DashboardPage = () => {
  const { user } = useAuth();
  const { announce, getVoiceProps, reducedMotion } = useAccessibility();
  const location = useLocation();
  const navigate = useNavigate();

  const activeTab = resolveTabFromPathname(location.pathname);

  const userRole = (user?.role || '').toLowerCase();
  const isAdminOrCoordinator =
    userRole === 'admin' || userRole === 'administrador' || userRole === 'coordinador_paedis';

  const handleTabChange = (targetTab) => {
    const nextPath = TAB_TO_PATH[targetTab] || `/${targetTab}`;
    if (location.pathname !== nextPath && !location.pathname.startsWith(`${nextPath}/`)) {
      runViewTransition(
        () => {
          navigate(nextPath);
        },
        { reducedMotion, mode: 'crossfade' }
      );
    }
  };

  // Protección de seguridad RBAC: Si un estudiante navega a /panel-admin, redirigir inmediatamente a /centro-de-ayuda
  useEffect(() => {
    if (activeTab === 'admin-panel' && !isAdminOrCoordinator) {
      navigate('/centro-de-ayuda', { replace: true });
    }
  }, [activeTab, isAdminOrCoordinator, navigate]);

  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedSubmodule, setSelectedSubmodule] = useState(null);
  const [selectedArticle, setSelectedArticle] = useState(null);
  const [transitionCategoryId, setTransitionCategoryId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [purposeFilter, setPurposeFilter] = useState('all');
  const [faqExpanded, setFaqExpanded] = useState(null);

  // Estado dinámico de categorías y sincronización con API pública de Centro de Ayuda (sin fallback silencioso)
  const [categories, setCategories] = useState([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState(null);

  const loadCategories = useCallback(() => {
    setIsLoadingCategories(true);
    setCategoriesError(null);
    api.getModules()
      .then((res) => {
        if (!res || res.success === false) {
          throw new Error(res?.message || 'Error en la respuesta del catálogo de trámites');
        }
        const remoteCategories = res?.data || res?.categories;
        if (Array.isArray(remoteCategories)) {
          setCategories(remoteCategories);
        } else {
          setCategories([]);
        }
      })
      .catch((err) => {
        console.error('[DashboardPage] Error al obtener trámites desde API pública:', err);
        setCategoriesError(err.message || 'No se pudo conectar con el servidor de contenidos. Por favor reintenta la conexión.');
        setCategories([]);
      })
      .finally(() => {
        setIsLoadingCategories(false);
      });
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories, location.pathname]);

  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false);

  // Registrar uso del simulador para las métricas del panel de administración y restablecer scroll
  useEffect(() => {
    if (activeTab !== 'admin-panel') {
      setIsAdminMenuOpen(false);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    if (activeTab === 'toma-ramos') {
      api.logSimulatorUsage().catch((err) => {
        console.warn('[DashboardPage] No se pudo registrar el uso del simulador:', err);
      });
    }
  }, [activeTab]);

  // Sincronización de título de página y avisos accesibles para lectores de pantalla como NVDA (WCAG 2.4.2)
  useEffect(() => {
    const TAB_TITLES = {
      'centro-ayuda': 'Centro de Ayuda y Preguntas Frecuentes | Nexo360 - Duoc UC Alameda',
      'toma-ramos': 'Simulador de Toma de Ramos | Nexo360 - Duoc UC Alameda',
      'biblioteca': 'Biblioteca Alameda | Nexo360 - Duoc UC Alameda',
      'vivo-duoc': 'Experiencia Vivo — Manual y Guía de Servicios | Nexo360 - Duoc UC Alameda',
      'tickets': 'Servicios Digitales | Nexo360 - Duoc UC Alameda',
      'perfil': 'Mi Perfil Institucional PAEDIS | Nexo360 - Duoc UC Alameda',
      'admin-panel':
        (user?.role || '').toLowerCase() === 'coordinador_paedis'
          ? 'Panel PAEDIS | Nexo360 - Duoc UC Alameda'
          : 'Panel Admin | Nexo360 - Duoc UC Alameda',
    };
    const title = TAB_TITLES[activeTab] || 'Nexo360 | Duoc UC - Sede Alameda';
    document.title = title;
  }, [activeTab]);

  const openGuideModalWithTransition = useCallback(
    (category, submodule = null, article = null) => {
      if (!category) return;
      runViewTransition(
        () => {
          setSelectedCategory(category);
          setSelectedSubmodule(submodule);
          setSelectedArticle(article);
        },
        {
          reducedMotion,
          mode: 'shared',
          beforeCapture: () => {
            setTransitionCategoryId(category.id);
          },
        }
      );
    },
    [reducedMotion]
  );

  const handleOpenCategory = (category) => {
    openGuideModalWithTransition(category, null, null);
  };

  const handleOpenSubmodule = (category, submodule) => {
    openGuideModalWithTransition(category, submodule, null);
  };

  const handleOpenArticleDirectly = (category, submodule, article) => {
    openGuideModalWithTransition(category, submodule, article);
  };

  const handleSelectIntentShortcut = (shortcut) => {
    const cat = categories.find((c) => c.id === shortcut.categoryId);
    if (!cat) return;
    const sub = cat.submodules.find((s) => s.id === shortcut.submoduleId) || null;
    if (!sub) return;
    openGuideModalWithTransition(cat, sub, null);
  };

  const handleOpenPromotedArticle = (promoted) => {
    const cat = categories.find((c) => c.id === promoted.categoryId);
    const sub = cat?.submodules.find((s) => s.id === promoted.submoduleId);
    const art = sub?.articles.find((a) => String(a.id) === String(promoted.id));
    if (cat && sub && art) {
      handleOpenArticleDirectly(cat, sub, art);
    } else if (promoted.url && String(promoted.url).startsWith('http')) {
      window.open(promoted.url, '_blank', 'noopener,noreferrer');
    }
  };

  const searchAnalysis = useMemo(
    () =>
      analyzeDashboardSearch({
        categories,
        searchTerm,
        purposeFilter,
        purposeGroups: PURPOSE_GROUPS,
        getSubmoduleBoost: (sub, { isCertificadoNotasIntent, isTomaRamosIntent }) => {
          let boost = 0;
          if (isCertificadoNotasIntent) {
            if (sub.id === 'certificados-alumnos-notas') boost += 50;
            if (sub.id === 'notas-examenes') boost += 30;
          }
          if (isTomaRamosIntent && sub.id === 'inscripcion-asignaturas') {
            boost += 60;
          }
          return boost;
        },
      }),
    [categories, searchTerm, purposeFilter]
  );

  const userName = user?.fullName || user?.nombre || getStudentDisplayName(user);
  const userCampus = DEFAULT_CAMPUS;

  const hasSearchText = searchTerm.trim().length > 0;
  const isHeroSearchMode =
    activeTab === 'centro-ayuda' &&
    (hasSearchText || purposeFilter !== 'all');
  const activePurposeGroup = PURPOSE_GROUPS.find((g) => g.id === purposeFilter);

  const handleClearSearchAndFilter = useCallback(() => {
    setSearchTerm('');
    setPurposeFilter('all');
  }, []);

  const handleOpenFullCalendar = useCallback(() => {
    if (PROMOTED_ARTICLES[0]) {
      handleOpenPromotedArticle(PROMOTED_ARTICLES[0]);
    }
  }, [categories]);

  const quickShortcutsList = [
    {
      tab: 'toma-ramos',
      label: 'Simulador Toma de Ramos',
      Icon: Package,
      voice: 'Ir al Simulador Toma de Ramos',
    },
    {
      tab: 'biblioteca',
      label: 'Reserva Biblioteca',
      Icon: BookOpen,
      voice: 'Ir a Reserva Biblioteca',
    },
    {
      tab: 'tickets',
      label: 'Servicios Digitales',
      Icon: Laptop,
      voice: 'Ir a Servicios Digitales',
    },
  ];

  const renderQuickShortcuts = (isCompact = false) => (
    <nav
      aria-label="Accesos directos a servicios estudiantiles"
      className={`grid grid-cols-1 sm:grid-cols-3 gap-2.5 ${isCompact ? '' : 'pt-1'}`}
    >
      {quickShortcutsList.map(({ tab, label, Icon, voice }) => (
        <button
          key={tab}
          type="button"
          onClick={() => handleTabChange(tab)}
          {...getVoiceProps(voice)}
          className={`nexo-glass-on-dark group ${
            isCompact ? 'min-h-[48px] px-3 py-2.5' : 'min-h-[56px] px-4 py-3'
          } rounded-xl hover:bg-white/15 border hover:border-[#FFB800]/70 flex items-center justify-between gap-2 text-left transition-all duration-200 ease-out motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB800]`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Icon className="w-4 h-4 text-[#FFB800] shrink-0" aria-hidden="true" />
            <span className="text-xs font-bold text-white leading-snug">
              {label}
            </span>
          </div>
          <ArrowRight
            className="w-4 h-4 text-slate-300 group-hover:text-[#FFB800] group-hover:translate-x-0.5 transition-all duration-200 ease-out motion-reduce:transition-none shrink-0"
            aria-hidden="true"
          />
        </button>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col nexo-clean-blue-canvas text-slate-900 transition-colors w-full max-w-full overflow-x-clip">
      {/* 1. Barra de Preferencias de Lectura y Visualización (Limpia y Amigable) */}
      <AccessibilityBar />

      {/* 2. Navegación Principal Luminosa */}
      <UnifiedNavbar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        isSearchActive={isHeroSearchMode}
        onOpenFullCalendar={handleOpenFullCalendar}
        isAdminMenuOpen={isAdminMenuOpen}
        onToggleAdminMenu={() => setIsAdminMenuOpen((prev) => !prev)}
      />

      {/* 3. Contenido Principal */}
      <main
        id="main-content"
        tabIndex="-1"
        aria-label="Contenido principal de Nexo360"
        className={`flex-1 w-full max-w-none pt-0 px-4 sm:px-6 lg:px-10 focus:outline-none ${
          activeTab === 'centro-ayuda' ? 'pb-0' : 'pb-20 sm:pb-24'
        }`}
      >
        {activeTab === 'centro-ayuda' && (
          <div key={activeTab} className={`flex flex-col ${!reducedMotion ? 'nexo-view-crossfade' : ''}`}>
            {/* BANDA 1: HERO INMERSIVO CON DEGRADADO METALIZADO DUOC */}
            <section
              aria-labelledby="main-summary-heading"
              className={`duoc-banner-metallic relative -mx-4 sm:-mx-6 lg:-mx-10 px-4 sm:px-6 lg:px-10 text-white overflow-hidden transition-all duration-200 ease-out motion-reduce:transition-none ${
                isHeroSearchMode
                  ? 'pt-5 pb-6 sm:pt-6 sm:pb-7 lg:pt-7 lg:pb-8'
                  : 'pt-7 pb-9 sm:pt-12 sm:pb-12 lg:pt-14 lg:pb-14'
              }`}
            >
              <div className="nexo-hero-grid absolute inset-0 pointer-events-none" aria-hidden="true" />

              <div className="nexo-fluid-container relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start transition-all duration-200 ease-out motion-reduce:transition-none">
                {/* Columna izquierda: Identidad editorial, H1 protagonista, Spotlight Search */}
                <div
                  className={`${
                    isHeroSearchMode ? 'lg:col-span-6 space-y-4' : 'lg:col-span-7 space-y-6'
                  } min-w-0 flex flex-col justify-between transition-all duration-200 ease-out motion-reduce:transition-none`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5 mb-2.5">
                      <span className="inline-block w-6 h-0.5 bg-[#FFB800]" aria-hidden="true" />
                      <p className="text-xs font-semibold text-slate-200">
                        Duoc UC — Sede Alameda • Portal de Orientación Estudiantil
                      </p>
                      <span className="nexo-glass-on-dark font-mono text-[11px] font-semibold text-[#FFB800] border px-2 py-0.5 rounded-md">
                        2026
                      </span>
                    </div>

                    <h1
                      id="main-summary-heading"
                      {...getVoiceProps(`Bienvenido a Nexo360, ${userName}. Duoc UC ${userCampus}, Portal de Orientación Estudiantil`)}
                      className="nexo-fluid-hero-title font-extrabold tracking-tight text-white leading-[1.08] text-left"
                    >
                      Bienvenido a Nexo360, {userName}
                    </h1>

                    {!isHeroSearchMode && (
                      <p
                        {...getVoiceProps(
                          'Nexo360 es la plataforma oficial de orientación, trámites estudiantiles, accesibilidad PAEDIS y simulación académica de Duoc UC - Sede Alameda. Encuentra guías paso a paso, requisitos, simuladores prácticos y enlaces directos a tus servicios estudiantiles.'
                        )}
                        className="mt-3.5 text-slate-200 text-sm sm:text-base max-w-2xl leading-relaxed text-left font-normal"
                      >
                        Nexo360 es la plataforma oficial de orientación, trámites estudiantiles, accesibilidad PAEDIS y simulación académica de Duoc UC - Sede Alameda. Encuentra guías paso a paso, requisitos, simuladores prácticos y enlaces directos a tus servicios estudiantiles.
                      </p>
                    )}
                  </div>

                  <div className="pt-1">
                    <SearchBar
                      searchTerm={searchTerm}
                      onSearchChange={setSearchTerm}
                      resultsCount={searchAnalysis.categories.length}
                      matchedSectionsCount={searchAnalysis.matchedSubmodules.length}
                      matchedArticlesCount={searchAnalysis.matchedArticles.length}
                      showQuickTopics={!isHeroSearchMode}
                      activeFilterLabel={purposeFilter !== 'all' ? activePurposeGroup?.label || '' : ''}
                      onClearAll={handleClearSearchAndFilter}
                    />
                  </div>

                  {/* Franja compacta de 3 accesos directos destacados en modo normal */}
                  {!isHeroSearchMode && renderQuickShortcuts(false)}
                </div>

                {/* Columna derecha: Calendario Académico en reposo, o Temas Frecuentes + Accesos durante búsqueda */}
                {isHeroSearchMode ? (
                  <div
                    className={`lg:col-span-6 min-w-0 flex-col justify-start transition-all duration-200 ease-out motion-reduce:transition-none ${
                      hasSearchText ? 'hidden md:flex' : 'flex'
                    }`}
                  >
                    <div className="nexo-glass-on-dark rounded-2xl p-4 sm:p-5 border border-white/20 space-y-4">
                      <QuickTopicsDock
                        searchTerm={searchTerm}
                        onSelectTopic={setSearchTerm}
                        className="mt-0"
                      />
                      <div className="pt-3 border-t border-white/15">
                        {renderQuickShortcuts(true)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="hidden md:flex lg:col-span-5 min-w-0 flex-col justify-start transition-all duration-200 ease-out motion-reduce:transition-none">
                    <div className="rounded-2xl bg-white text-slate-900 p-1.5 border border-[#BFD3E6]/40 shadow-[0_20px_40px_-16px_rgba(0,27,46,0.38)]">
                      <AcademicMonthCalendar onOpenFullCalendar={handleOpenFullCalendar} />
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* BANDA 2: RESULTADOS DE BÚSQUEDA + GUÍAS DESTACADAS + CONSULTAS RÁPIDAS (#F7F8FA) */}
            <div
              className={`nexo-fluid-container transition-all duration-200 ease-out motion-reduce:transition-none ${
                isHeroSearchMode ? 'pt-5 pb-10 sm:pt-6 space-y-8' : 'nexo-fluid-section-py space-y-12'
              }`}
            >

            {/* RESULTADOS DIRECTOS DE BÚSQUEDA */}
            {searchTerm.trim() !== '' && (
              <section
                aria-labelledby="direct-search-results-heading"
                className="bg-white rounded-2xl p-6 sm:p-7 border border-neutral-200/80 space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-100 pb-4">
                  <div>
                    <h2
                      id="direct-search-results-heading"
                      {...getVoiceProps(`Resultados para ${searchTerm}`)}
                      className="text-lg sm:text-xl font-bold text-neutral-900"
                    >
                      Resultados para &ldquo;{searchTerm}&rdquo;
                    </h2>
                    <p className="text-xs text-neutral-600 mt-0.5">
                      Selecciona un trámite para ver sus instrucciones o ir al portal oficial.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearSearchAndFilter}
                    {...getVoiceProps('Cerrar búsqueda')}
                    className="min-h-[44px] px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 font-semibold text-xs rounded-xl transition-colors self-start sm:self-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49]"
                  >
                    Cerrar búsqueda
                  </button>
                </div>

                {/* Banner de Intencionalidad Específica: Certificados de Notas Vivo Duoc */}
                {searchAnalysis.isCertificadoNotasIntent && (
                  <IntentPortalBanner
                    tag="Acceso Oficial Directo — Vivo Duoc"
                    title="Portal de Certificados y Concentración de Notas"
                    description="Descarga de forma inmediata tu Certificado de Notas, Concentración de Calificaciones y Alumno Regular con firma electrónica avanzada y código QR oficial."
                    getVoiceProps={getVoiceProps}
                  >
                    <a
                      href="https://experienciavivo.duoc.cl/alumnos/certificados"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Abrir portal oficial de Certificados Vivo Duoc (nueva pestaña)"
                      {...getVoiceProps('Ir a Certificados Vivo Duoc')}
                      className="min-h-[44px] px-5 py-2.5 bg-brand-navy hover:bg-brand-navyDark text-white font-medium text-xs sm:text-sm rounded-xl inline-flex items-center gap-2 shadow-xs transition-transform active:scale-95 shrink-0"
                    >
                      <span>Ir a Certificados Vivo Duoc</span>
                      <span className="sr-only"> (abre en nueva pestaña)</span>
                    </a>
                  </IntentPortalBanner>
                )}

                {/* Banner de Intencionalidad Específica: Toma de Ramos Oficial Duoc UC */}
                {searchAnalysis.isTomaRamosIntent && (
                  <IntentPortalBanner
                    tag="Portal Oficial — Experiencia Vivo Duoc UC"
                    title="Inscripción de Asignaturas (Toma de Ramos)"
                    description="Accede a Experiencia Vivo de Duoc UC - Sede Alameda para inscribir tus asignaturas, revisar secciones y confirmar tu carga horaria del semestre."
                    getVoiceProps={getVoiceProps}
                  >
                    <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
                      <p className="text-xs font-medium text-brand-navy bg-sky-50 border border-sky-200 rounded-lg px-3 py-1.5">
                        Ruta: Inicia sesión → Menú lateral → Inscripción de Asignaturas
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <a
                          href="https://portalinsc.duoc.cl/webdynpro/dispatcher/duoc.com.student/sicol/StudentSicol?inportal=xi#"
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Abrir Portal Oficial de Inscripción de Asignaturas (Toma de Ramos) (nueva pestaña)"
                          {...getVoiceProps('Ir a Toma de Ramos Oficial')}
                          className="min-h-[44px] px-5 py-2.5 bg-brand-navy hover:bg-brand-navyDark text-white font-medium text-xs sm:text-sm rounded-xl inline-flex items-center gap-2 shadow-xs transition-transform active:scale-95"
                        >
                          <span>Ir a Toma de Ramos Oficial</span>
                          <span className="sr-only"> (abre en nueva pestaña)</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleTabChange('toma-ramos')}
                          {...getVoiceProps('Practicar en Simulador de Toma de Ramos')}
                          className="min-h-[44px] px-4 py-2.5 bg-brand-gold hover:bg-amber-400 text-slate-950 font-medium text-xs sm:text-sm rounded-xl inline-flex items-center gap-2 shadow-xs transition-transform active:scale-95"
                        >
                          <Package className="w-4 h-4 text-slate-950" aria-hidden="true" />
                          <span>Practicar en Simulador</span>
                        </button>
                      </div>
                    </div>
                  </IntentPortalBanner>
                )}

                {searchAnalysis.matchedSubmodules.length === 0 &&
                searchAnalysis.matchedArticles.length === 0 ? (
                  <div className="text-center py-8">
                    <HelpCircle
                      className="w-10 h-10 text-neutral-400 mx-auto mb-2.5"
                      aria-hidden="true"
                    />
                    <h3
                      {...getVoiceProps(`No encontramos resultados para ${searchTerm}`)}
                      className="text-base font-bold text-neutral-900"
                    >
                      No encontramos resultados para &ldquo;{searchTerm}&rdquo;
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-500 mt-1">
                      Prueba con términos como &ldquo;inasistencia&rdquo;, &ldquo;gratuidad&rdquo;, &ldquo;TNE&rdquo;, &ldquo;congelar&rdquo; o &ldquo;MFA&rdquo;.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Columna 1: Trámites Directos */}
                    <div className="space-y-3">
                      <h3
                        {...getVoiceProps(`Trámites y apartados encontrados: ${searchAnalysis.matchedSubmodules.length}`)}
                        className="text-xs font-semibold text-neutral-500 normal-case tracking-normal flex items-center gap-1.5"
                      >
                        <Layers className="w-3.5 h-3.5 text-brand-navy" aria-hidden="true" />
                        <span>
                          Trámites y apartados ({searchAnalysis.matchedSubmodules.length})
                        </span>
                      </h3>
                      <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                        {searchAnalysis.matchedSubmodules.slice(0, 8).map(({ category, submodule }) => {
                          const subCardVoiceProps = getVoiceProps(
                            `${submodule.title}. ${submodule.intentGoal || submodule.description}`
                          );
                          return (
                            <div
                              key={`${category.id}-${submodule.id}`}
                              {...subCardVoiceProps}
                              onFocus={(event) => {
                                if (event.target === event.currentTarget) {
                                  subCardVoiceProps.onFocus(event);
                                }
                              }}
                              className="p-4 rounded-xl bg-neutral-50/80 hover:bg-white border border-neutral-200/80 hover:border-slate-300 transition-all flex flex-col justify-between gap-3"
                            >
                              <div>
                                <span className="text-[11px] font-medium text-neutral-500">
                                  {category.title}
                                </span>
                                <h4 className="text-sm sm:text-base font-bold text-neutral-900 mt-0.5">
                                  {submodule.title}
                                </h4>
                                <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                                  {submodule.intentGoal || submodule.description}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-200/60">
                                <button
                                  type="button"
                                  onClick={() => handleOpenSubmodule(category, submodule)}
                                  {...getVoiceProps(`Ver pasos de ${submodule.title}`)}
                                  className="min-h-[44px] px-4 py-2 bg-brand-navy hover:bg-brand-navyDark text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <span>Ver pasos</span>
                                </button>
                                <a
                                  href={submodule.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`${submodule.actionLabel} para ${submodule.title} (abre en nueva pestaña)`}
                                  {...getVoiceProps(`${submodule.actionLabel} para ${submodule.title}`)}
                                  className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-neutral-100 text-neutral-700 font-semibold text-xs rounded-xl border border-neutral-200/90 inline-flex items-center gap-1.5 transition-colors"
                                >
                                  <span>{submodule.actionLabel}</span>
                                  <span className="sr-only"> (abre en nueva pestaña)</span>
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Columna 2: Artículos Oficiales */}
                    <div className="space-y-3">
                      <h3
                        {...getVoiceProps(`Artículos de ayuda encontrados: ${searchAnalysis.matchedArticles.length}`)}
                        className="text-xs font-semibold text-neutral-500 normal-case tracking-normal flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 text-brand-navy" aria-hidden="true" />
                        <span>
                          Artículos de ayuda ({searchAnalysis.matchedArticles.length})
                        </span>
                      </h3>
                      <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                        {searchAnalysis.matchedArticles.slice(0, 8).map((art) => {
                          const artCardVoiceProps = getVoiceProps(
                            `${art.title}. ${art.summary || ''}`
                          );
                          return (
                            <div
                              key={art.id}
                              {...artCardVoiceProps}
                              onFocus={(event) => {
                                if (event.target === event.currentTarget) {
                                  artCardVoiceProps.onFocus(event);
                                }
                              }}
                              className="p-4 rounded-xl bg-neutral-50/80 hover:bg-white border border-neutral-200/80 hover:border-slate-300 transition-all space-y-2"
                            >
                              <span className="text-[11px] font-medium text-neutral-500 block">
                                {art.submodule.title}
                              </span>
                              <h4 className="text-sm font-bold text-neutral-900">
                                {art.title}
                              </h4>
                              <p className="text-xs text-neutral-600 leading-relaxed line-clamp-2">
                                {art.summary}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 pt-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenArticleDirectly(art.category, art.submodule, art)}
                                  {...getVoiceProps(`Leer guía: ${art.title}`)}
                                  className="min-h-[44px] px-4 py-2 bg-brand-navy hover:bg-brand-navyDark text-white font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <BookOpen className="w-3.5 h-3.5 text-brand-gold" aria-hidden="true" />
                                  <span>Leer guía</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenSubmodule(art.category, art.submodule)}
                                  {...getVoiceProps(`Ver trámite: ${art.submodule.title}`)}
                                  className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-neutral-100 text-brand-navy font-semibold text-xs rounded-xl border border-neutral-200/90 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <span>Ver trámite</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </section>
            )}



            {/* RESULTADOS POR FILTRO DE ÁREA CUANDO NO HAY BÚSQUEDA POR TEXTO */}
            {purposeFilter !== 'all' && searchTerm.trim() === '' && (
              <section
                aria-labelledby="filtered-categories-results-heading"
                className="bg-white rounded-2xl p-6 sm:p-7 border border-neutral-200/80 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-100 pb-4">
                  <div>
                    <h2
                      id="filtered-categories-results-heading"
                      {...getVoiceProps(`Categorías filtradas: ${activePurposeGroup?.label || ''}`)}
                      className="text-lg sm:text-xl font-bold text-neutral-900"
                    >
                      Áreas en {activePurposeGroup?.label || 'Filtro activo'} ({searchAnalysis.categories.length})
                    </h2>
                    <p className="text-xs text-neutral-600 mt-0.5">
                      Mostrando las categorías y trámites correspondientes al filtro seleccionado.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearSearchAndFilter}
                    {...getVoiceProps('Limpiar filtro de área')}
                    className="min-h-[44px] px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 font-semibold text-xs rounded-xl transition-colors self-start sm:self-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49]"
                  >
                    Limpiar filtro
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                  {searchAnalysis.categories.map((category) => (
                    <ModuleCard
                      key={`filtered-${category.id}`}
                      category={category}
                      isTransitionSource={!selectedCategory && transitionCategoryId === category.id}
                      onSelect={handleOpenCategory}
                      onSelectSubmodule={handleOpenSubmodule}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* GUÍAS DESTACADAS (BENTO EDITORIAL ASIMÉTRICO) */}
            <section aria-labelledby="promoted-articles-heading" className="space-y-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2
                    id="promoted-articles-heading"
                    {...getVoiceProps('Guías destacadas basadas en el Centro de Ayuda de Duoc UC.')}
                    className="nexo-fluid-section-title font-bold text-[#001B2E] tracking-tight text-left"
                  >
                    Guías destacadas
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed text-left font-normal">
                    Guías clave basadas en el Centro de Ayuda de Duoc UC.
                  </p>
                </div>
                <a
                  href="https://centroayuda.duoc.cl/hc/es-419"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Ver portal oficial del Centro de Ayuda centroayuda.duoc.cl (abre en nueva pestaña)"
                  {...getVoiceProps('Ver portal de ayuda oficial')}
                  className="nexo-text-link hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#002B49] hover:text-[#004473] dark:text-sky-300 dark:hover:text-sky-200 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm transition-colors"
                >
                  <span>centroayuda.duoc.cl</span>
                  <span className="sr-only"> (abre en nueva pestaña)</span>
                </a>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {PROMOTED_ARTICLES[0] && (
                  <article className="lg:col-span-6 min-w-0 h-full bg-[#001B2E] text-white rounded-2xl p-5 sm:p-8 border border-[#002B49] flex flex-col justify-between gap-5 sm:gap-6 shadow-[0_14px_32px_-14px_rgba(0,27,46,0.35)]">
                    <div className="space-y-3">
                      <span className="inline-block font-mono text-[11px] font-bold tracking-wider text-[#FFB800]">
                        01 · {PROMOTED_ARTICLES[0].badge}
                      </span>
                      <h3 className="text-lg sm:text-xl font-bold text-white leading-snug text-left">
                        {PROMOTED_ARTICLES[0].title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-normal text-left">
                        {PROMOTED_ARTICLES[0].summary}
                      </p>
                    </div>

                    <div className="mt-auto pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => handleOpenPromotedArticle(PROMOTED_ARTICLES[0])}
                        {...getVoiceProps(`Leer guía de ${PROMOTED_ARTICLES[0].title}`)}
                        className="min-h-[44px] px-4 py-2 bg-[#FFB800] hover:bg-[#E6A500] text-[#001B2E] text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-[#001B2E]" aria-hidden="true" />
                        <span>Leer guía</span>
                      </button>
                      <a
                        href={PROMOTED_ARTICLES[0].url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Ir al portal oficial de ${PROMOTED_ARTICLES[0].title} (abre en nueva pestaña)`}
                        {...getVoiceProps(`Ir al artículo oficial: ${PROMOTED_ARTICLES[0].title}`)}
                        className="nexo-text-link-on-dark text-xs font-medium text-sky-300 hover:text-sky-200 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm inline-flex items-center gap-1 transition-colors"
                      >
                        <span>Ir al portal oficial</span>
                        <span className="sr-only"> (abre en nueva pestaña)</span>
                      </a>
                    </div>
                  </article>
                )}

                <div className="lg:col-span-6 min-w-0 h-full bg-white border border-[#D5E2EE] rounded-2xl divide-y divide-[#E2ECF5] flex flex-col justify-between shadow-[0_2px_10px_-4px_rgba(0,43,73,0.06)]">
                  {PROMOTED_ARTICLES.slice(1).map((promoted, idx) => (
                    <article
                      key={promoted.id}
                      className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <span className="inline-block font-mono text-[11px] font-semibold text-slate-500">
                          {String(idx + 2).padStart(2, '0')} · {promoted.badge}
                        </span>
                        <h3 className="text-sm sm:text-base font-bold text-[#001B2E] leading-snug text-left">
                          {promoted.title}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed font-normal text-left">
                          {promoted.summary}
                        </p>
                      </div>

                      <div className="mt-auto pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenPromotedArticle(promoted)}
                          {...getVoiceProps(`Leer guía de ${promoted.title}`)}
                          className="min-h-[44px] px-3.5 py-2 bg-[#001B2E] hover:bg-[#002B49] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-[#FFB800]" aria-hidden="true" />
                          <span>Leer guía</span>
                        </button>
                        <a
                          href={promoted.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Ir al portal oficial de ${promoted.title} (abre en nueva pestaña)`}
                          {...getVoiceProps(`Ir al artículo oficial: ${promoted.title}`)}
                          className="nexo-text-link text-xs font-medium text-[#002B49] hover:text-[#004473] dark:text-sky-300 dark:hover:text-sky-200 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm inline-flex items-center gap-1 transition-colors"
                        >
                          <span>Ir al portal oficial</span>
                          <span className="sr-only"> (abre en nueva pestaña)</span>
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </section>

            {/* CONSULTAS RÁPIDAS (GRILLA EDITORIAL NUMERADA 3x3) */}
            <section aria-labelledby="intent-shortcuts-heading" className="space-y-4">
              <div>
                <h2
                  id="intent-shortcuts-heading"
                  {...getVoiceProps('Consultas rápidas. Elige una situación para ver directamente los requisitos y pasos a seguir.')}
                  className="nexo-fluid-section-title font-bold text-[#001B2E] tracking-tight"
                >
                  Consultas rápidas
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Elige una situación para ver directamente los requisitos y pasos a seguir.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 bg-white border border-[#D5E2EE] rounded-2xl overflow-hidden shadow-[0_2px_10px_-4px_rgba(0,43,73,0.06)]">
                {INTENT_SHORTCUTS.map((shortcut, idx) => {
                  const IconComp = INTENT_ICON_MAP[shortcut.iconName] || Compass;
                  const itemNumber = String(idx + 1).padStart(2, '0');
                  return (
                    <button
                      key={shortcut.id}
                      type="button"
                      onClick={() => handleSelectIntentShortcut(shortcut)}
                      aria-haspopup="dialog"
                      {...getVoiceProps(`${shortcut.question}. ${shortcut.subtitle}`)}
                      className="relative h-full min-w-0 p-5 sm:p-6 border-b border-r border-[#E2ECF5] hover:bg-[#F2F7FC] transition-colors motion-reduce:transition-none text-left flex flex-col justify-between group cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800]"
                    >
                      {/* Barra lateral izquierda dorada en hover/focus */}
                      <span
                        className="absolute inset-y-0 left-0 w-[3px] bg-transparent group-hover:bg-[#FFB800] group-focus-visible:bg-[#FFB800] transition-colors duration-200 motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-xs font-bold text-slate-500 group-hover:text-[#002B49] transition-colors">
                              {itemNumber}
                            </span>
                            <div
                              className="w-8 h-8 rounded-lg bg-[#F2F7FC] border border-[#D5E2EE] text-[#002B49] group-hover:bg-[#001B2E] group-hover:text-[#FFB800] group-hover:border-[#001B2E] flex items-center justify-center transition-colors duration-200 motion-reduce:transition-none shrink-0"
                              aria-hidden="true"
                            >
                              <IconComp className="w-4 h-4" aria-hidden="true" />
                            </div>
                          </div>
                          <span className="text-[11px] font-medium text-slate-600">
                            {shortcut.badge}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[#001B2E] group-hover:text-[#002B49] transition-colors leading-snug">
                          {shortcut.question}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed font-normal">
                          {shortcut.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
            </div>

            {/* BANDA 3: CATEGORÍAS DE AYUDA (FONDO BLANCO PURO DE ANCHO COMPLETO) */}
            <section
              aria-labelledby="modules-grid-heading"
              className="-mx-4 sm:-mx-6 lg:-mx-10 px-4 sm:px-6 lg:px-10 nexo-fluid-section-py bg-white border-y border-[#D5E2EE]"
            >
              <div className="nexo-fluid-container space-y-8">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2
                      id="modules-grid-heading"
                      {...getVoiceProps('Categorías de ayuda. Explora por área o selecciona directamente uno de los trámites de cada tarjeta.')}
                      className="nexo-fluid-section-title font-bold text-[#001B2E] tracking-tight"
                    >
                      Categorías de ayuda
                    </h2>
                    <span className="font-mono text-[11px] font-semibold text-[#002B49] bg-[#F2F7FC] border border-[#D5E2EE] px-2 py-0.5 rounded-md">
                      {searchAnalysis.categories.length} áreas
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                    Explora por área o selecciona directamente uno de los trámites de cada tarjeta.
                  </p>
                </div>

                {/* Filtro limpio tipo editorial */}
                <div
                  role="group"
                  aria-label="Filtrar categorías por área"
                  className="flex flex-wrap gap-1.5"
                >
                  {PURPOSE_GROUPS.map((group) => {
                    const isSelected = purposeFilter === group.id;
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => {
                          setPurposeFilter(group.id);
                          announce(`Mostrando: ${group.label}`);
                        }}
                        aria-pressed={isSelected}
                        {...getVoiceProps(
                          `Filtrar categorías: ${group.label}${isSelected ? ', seleccionado' : ''}`
                        )}
                        className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold border transition-all duration-200 motion-reduce:transition-none active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800] ${
                          isSelected
                            ? 'bg-[#001B2E] text-white border-[#001B2E] shadow-xs'
                            : 'bg-[#F2F7FC] hover:bg-[#EAF2FA] text-slate-700 hover:text-[#001B2E] border-[#D5E2EE]'
                        }`}
                      >
                        {group.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isLoadingCategories ? (
                <div
                  className="text-center py-12 bg-[#F7F8FA] rounded-2xl border border-neutral-200 p-8"
                  role="status"
                  aria-live="polite"
                >
                  <div className="w-8 h-8 border-4 border-brand-navy border-t-transparent rounded-full animate-spin mx-auto mb-3" aria-hidden="true" />
                  <p className="text-sm font-semibold text-neutral-700">Cargando trámites y procedimientos disponibles...</p>
                </div>
              ) : categoriesError ? (
                <div
                  className="text-center py-12 bg-[#F7F8FA] rounded-2xl border border-red-200 p-8"
                  role="alert"
                >
                  <ShieldAlert className="w-10 h-10 text-red-500 mx-auto mb-2.5" aria-hidden="true" />
                  <h3 className="text-base font-bold text-neutral-900 mb-1">Error al cargar procedimientos</h3>
                  <p className="text-xs text-neutral-600 mb-4">{categoriesError}</p>
                  <button
                    type="button"
                    onClick={loadCategories}
                    className="min-h-[40px] px-5 py-2 bg-brand-navy hover:bg-brand-navyDark text-white text-xs font-semibold rounded-xl transition-all"
                  >
                    Reintentar conexión
                  </button>
                </div>
              ) : categories.length === 0 ? (
                <div className="text-center py-12 bg-[#F7F8FA] rounded-2xl border border-neutral-200 p-8">
                  <HelpCircle className="w-10 h-10 text-neutral-400 mx-auto mb-2.5" aria-hidden="true" />
                  <h3 className="text-base font-bold text-neutral-900">No hay trámites publicados disponibles</h3>
                  <p className="text-xs text-neutral-500 mt-1">El Centro de Ayuda no registra procedimientos vigentes en este momento.</p>
                </div>
              ) : searchAnalysis.categories.length === 0 ? (
                <div className="text-center py-12 bg-[#F7F8FA] rounded-2xl border border-neutral-200 p-8">
                  <HelpCircle
                    className="w-10 h-10 text-neutral-400 mx-auto mb-2.5"
                    aria-hidden="true"
                  />
                  <h3
                    {...getVoiceProps('No encontramos categorías con ese filtro')}
                    className="text-base font-bold text-neutral-900"
                  >
                    No encontramos categorías con ese filtro
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setPurposeFilter('all');
                    }}
                    {...getVoiceProps('Mostrar todas las categorías')}
                    className="mt-4 min-h-[40px] px-5 py-2 bg-brand-navy hover:bg-brand-navyDark text-white text-xs font-semibold rounded-xl transition-all"
                  >
                    Mostrar todas las categorías
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                  {searchAnalysis.categories.map((category) => (
                    <ModuleCard
                      key={category.id}
                      category={category}
                      isTransitionSource={!selectedCategory && transitionCategoryId === category.id}
                      onSelect={handleOpenCategory}
                      onSelectSubmodule={handleOpenSubmodule}
                    />
                  ))}
                </div>
              )}

              {/* ACCESO DIRECTO DISCRETO: CENTRO DE AYUDA PARA ESTUDIANTES ONLINE */}
              <div
                role="region"
                aria-label="Centro de Ayuda para estudiantes Online"
                className="bg-[#F7F8FA] border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className="w-10 h-10 rounded-xl bg-[#002B49] text-[#FFB81C] flex items-center justify-center shrink-0 shadow-xs"
                    aria-hidden="true"
                  >
                    <Globe className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      ¿Estudias en modalidad 100% online o Campus Virtual?
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {DUOC_ONLINE_HELP_CENTER.description}
                    </p>
                  </div>
                </div>
                <a
                  href={DUOC_ONLINE_HELP_CENTER.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${DUOC_ONLINE_HELP_CENTER.title} (abre en nueva pestaña)`}
                  {...getVoiceProps('Ir al Centro de Ayuda para estudiantes Online')}
                  className="min-h-[44px] px-4 py-2 bg-white hover:bg-slate-100 text-[#002B49] border border-slate-300 text-xs font-bold rounded-xl inline-flex items-center gap-2 transition-colors shrink-0 shadow-xs focus-visible:outline-2 focus-visible:outline-[#FFB800]"
                >
                  <span>{DUOC_ONLINE_HELP_CENTER.title}</span>
                  <span className="sr-only"> (abre en nueva pestaña)</span>
                </a>
              </div>
              </div>
            </section>

            {/* BANDA 4: PREGUNTAS FRECUENTES (ANCHO COMPLETO LIMPIO) */}
            <section
              aria-labelledby="faqs-heading"
              className="-mx-4 sm:-mx-6 lg:-mx-10 px-4 sm:px-6 lg:px-10 nexo-fluid-section-py bg-[#F2F7FC] border-t border-[#D5E2EE]"
            >
              <div className="nexo-fluid-container space-y-6">
                <div>
                  <span className="inline-block w-8 h-1 bg-[#FFB800] mb-3 rounded-full" aria-hidden="true" />
                  <h2
                    id="faqs-heading"
                    {...getVoiceProps('Preguntas frecuentes. Respuestas rápidas a las dudas más habituales del semestre.')}
                    className="nexo-fluid-section-title font-extrabold text-[#001B2E] tracking-tight"
                  >
                    Preguntas frecuentes
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                    Respuestas rápidas a las dudas más habituales del semestre en Sede Alameda.
                  </p>
                </div>

                {/* Acordeón a todo lo ancho en tarjeta blanca con bordes azul limpio */}
                <div className="w-full bg-white rounded-2xl border border-[#D5E2EE] divide-y divide-[#E2ECF5] px-5 sm:px-7 py-2 shadow-[0_2px_10px_-4px_rgba(0,43,73,0.06)]">
                  {OFFICIAL_DUOC_FAQS.map((faq, idx) => {
                    const isOpen = faqExpanded === idx;
                    const buttonId = `faq-btn-${idx}`;
                    const panelId = `faq-panel-${idx}`;

                    return (
                      <div key={faq.submoduleId} className="py-3.5">
                        <button
                          id={buttonId}
                          type="button"
                          onClick={() => setFaqExpanded(isOpen ? null : idx)}
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          {...getVoiceProps(faq.q)}
                          className="w-full min-h-[44px] flex items-center justify-between text-left gap-4 font-semibold text-slate-800 hover:text-[#001B2E] text-sm sm:text-base rounded-lg py-2 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800]"
                        >
                          <span>{faq.q}</span>
                          <ChevronDown
                            className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                              isOpen ? 'rotate-180 text-[#001B2E]' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>

                        {isOpen && (
                          <div
                            id={panelId}
                            role="region"
                            aria-labelledby={buttonId}
                            className="mt-2.5 pl-4 border-l-2 border-[#FFB800] space-y-3 animate-fade-in"
                          >
                            <p
                              {...getVoiceProps(faq.a)}
                              className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-[75ch]"
                            >
                              {faq.a}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const cat = categories.find((c) => c.id === faq.categoryId);
                                  const sub = cat?.submodules.find((s) => s.id === faq.submoduleId);
                                  const art = sub?.articles.find((a) => a.url === faq.articleUrl);
                                  if (cat && sub && art) {
                                    handleOpenArticleDirectly(cat, sub, art);
                                  } else if (cat && sub) {
                                    handleOpenSubmodule(cat, sub);
                                  }
                                }}
                                {...getVoiceProps(`Leer guía en Nexo360: ${faq.q}`)}
                                className="min-h-[44px] px-4 py-2 bg-[#001B2E] hover:bg-[#002B49] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800]"
                              >
                                <BookOpen className="w-3.5 h-3.5 text-[#FFB800]" aria-hidden="true" />
                                <span>Leer guía en Nexo360</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectIntentShortcut({
                                    categoryId: faq.categoryId,
                                    submoduleId: faq.submoduleId,
                                  })
                                }
                                {...getVoiceProps('Ver pasos del trámite')}
                                className="min-h-[44px] px-4 py-2 bg-[#F2F7FC] hover:bg-[#EAF2FA] text-slate-700 hover:text-[#001B2E] text-xs font-semibold rounded-xl border border-[#D5E2EE] inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800]"
                              >
                                <span>Ver pasos del trámite</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Vistas secundarias con crossfade suave */}
        {activeTab !== 'centro-ayuda' && (
          <div key={activeTab} className={!reducedMotion ? 'nexo-view-crossfade' : ''}>
            <Suspense
          fallback={
            <div
              role="status"
              aria-live="polite"
              className="p-12 text-center bg-white rounded-2xl border border-neutral-200/80 font-medium text-neutral-600"
            >
              Cargando sección...
            </div>
          }
        >
          {activeTab === 'toma-ramos' && (
            user && user.isRegisteredInDb === false ? (
              <div
                role="alert"
                aria-live="assertive"
                className="max-w-2xl mx-auto my-12 p-8 bg-white border border-slate-200 rounded-2xl text-center space-y-5"
              >
                <div className="w-16 h-16 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
                  <ShieldAlert className="w-8 h-8" aria-hidden="true" />
                </div>
                <div className="space-y-2">
                  <h2
                    {...getVoiceProps('Acceso Restringido al Simulador')}
                    className="text-xl sm:text-2xl font-bold text-neutral-900"
                  >
                    Acceso Restringido al Simulador
                  </h2>
                  <p className="text-sm sm:text-base text-neutral-700 leading-relaxed font-medium">
                    Para acceder al Simulador de Toma de Ramos debes acercarte a coordinación o administración para registrar tu cuenta oficial en Nexo360.
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleTabChange('centro-ayuda')}
                    {...getVoiceProps('Volver al Centro de Ayuda')}
                    className="min-h-[44px] px-6 py-2.5 bg-brand-navy hover:bg-brand-navyDark text-white font-bold text-sm rounded-xl transition-all shadow-xs cursor-pointer"
                  >
                    Volver al Centro de Ayuda
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <TomaRamosSimulator onExit={() => handleTabChange('centro-ayuda')} />
              </div>
            )
          )}

          {activeTab === 'biblioteca' && (
            <div>
              <BibliotecaView />
            </div>
          )}

          {activeTab === 'vivo-duoc' && (
            <div>
              <VivoDuocSummaryView />
            </div>
          )}

          {activeTab === 'tickets' && (
            <div>
              <ServiciosDigitalesTicketsView />
            </div>
          )}

          {activeTab === 'perfil' && (
            <div>
              <PerfilView />
            </div>
          )}

          {activeTab === 'admin-panel' && (
            isAdminOrCoordinator ? (
              <div className="w-full">
                <AdminLayout
                  onExit={() => handleTabChange('centro-ayuda')}
                  isMenuOpen={isAdminMenuOpen}
                  onMenuOpenChange={setIsAdminMenuOpen}
                />
              </div>
            ) : (
              <Navigate to="/centro-de-ayuda" replace />
            )
          )}
        </Suspense>
          </div>
        )}
      </main>

      {/* Modal de Categorías y Trámites */}
      {selectedCategory && (
        <ModuleModal
          category={selectedCategory}
          initialSubmodule={selectedSubmodule}
          initialArticle={selectedArticle}
          hasSharedTitleTransition={Boolean(transitionCategoryId)}
          onOpenSimulator={() => {
            setSelectedCategory(null);
            setSelectedSubmodule(null);
            setSelectedArticle(null);
            setTransitionCategoryId(null);
            handleTabChange('toma-ramos');
          }}
          onClose={() => {
            runViewTransition(
              () => {
                setSelectedCategory(null);
                setSelectedSubmodule(null);
                setSelectedArticle(null);
              },
              {
                reducedMotion,
                mode: 'shared',
                onFinish: () => {
                  setTransitionCategoryId(null);
                },
              }
            );
          }}
        />
      )}

      {/* BANDA 5: PIE DE PÁGINA INSTITUCIONAL DUOC UC - SEDE ALAMEDA */}
      <footer
        className={`bg-[#001B2E] text-slate-300 border-t-2 border-[#FFB800] pt-10 pb-16 sm:pb-12 px-4 sm:px-6 lg:px-10 text-xs ${
          activeTab === 'centro-ayuda' ? 'mt-0' : 'mt-14'
        }`}
      >
        <div className="nexo-fluid-container">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Bloque Izquierdo: Identidad institucional Nexo360 — Sede Alameda */}
            <div className="md:col-span-7 space-y-3 max-w-xl">
              <div className="flex items-center gap-2.5">
                <span className="inline-block w-5 h-0.5 bg-[#FFB800] shrink-0" aria-hidden="true" />
                <span className="font-bold text-white text-sm sm:text-base tracking-tight">
                  Nexo360 — Sede Alameda
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-normal">
                Plataforma de inducción y orientación accesible para la comunidad estudiantil de Sede Alameda.
                Gestión institucional conforme a la normativa de protección de datos (Ley N° 21.719).
              </p>
              <p className="text-xs text-slate-300">
                Guías de orientación basadas en portales oficiales de{' '}
                <a
                  href="https://www.duoc.cl"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Sitio web oficial www.duoc.cl (abre en nueva pestaña)"
                  className="nexo-text-link-on-dark font-medium text-sky-300 hover:text-sky-200 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm transition-colors"
                >
                  www.duoc.cl
                  <span className="sr-only"> (abre en nueva pestaña)</span>
                </a>
              </p>
            </div>

            {/* Bloque Derecho: Contacto y Mesa de Servicios */}
            <div className="md:col-span-5 space-y-3 border-t md:border-t-0 md:border-l border-white/10 pt-6 md:pt-0 md:pl-8">
              <span className="font-bold text-white text-sm tracking-tight block">
                Contacto y Mesa de Servicios
              </span>
              <dl className="divide-y divide-white/10 text-xs">
                <div className="py-2 flex flex-wrap items-baseline justify-between gap-2">
                  <dt className="text-slate-300 font-medium">Correo Sede Alameda</dt>
                  <dd>
                    <a
                      href="mailto:ayuda.alameda@duoc.cl"
                      {...getVoiceProps('Enviar correo a ayuda.alameda@duoc.cl')}
                      className="nexo-text-link-on-dark font-mono font-medium text-sky-300 hover:text-sky-200 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm transition-colors"
                    >
                      ayuda.alameda@duoc.cl
                    </a>
                  </dd>
                </div>
                <div className="py-2 flex flex-wrap items-baseline justify-between gap-2">
                  <dt className="text-slate-300 font-medium">Mesa de Servicios</dt>
                  <dd>
                    <a
                      href="tel:+56233844555"
                      className="nexo-text-link-on-dark font-mono font-medium text-sky-300 hover:text-sky-200 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm transition-colors"
                    >
                      +56 2 3384 4555
                    </a>
                  </dd>
                </div>
                <div className="py-2 flex flex-wrap items-baseline justify-between gap-2">
                  <dt className="text-slate-300 font-medium">WhatsApp</dt>
                  <dd>
                    <a
                      href="https://wa.me/56232394230"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="WhatsApp institucional Duoc UC (abre en nueva pestaña)"
                      className="nexo-text-link-on-dark font-mono font-medium text-sky-300 hover:text-sky-200 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm transition-colors"
                    >
                      +56 2 3239 4230
                      <span className="sr-only"> (abre en nueva pestaña)</span>
                    </a>
                  </dd>
                </div>
                <div className="pt-2 flex flex-wrap items-baseline justify-between gap-2">
                  <dt className="text-slate-300 font-medium">Llamadas salientes</dt>
                  <dd className="font-mono font-bold text-[#FFB800]">+56 600 088 2100</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="border-t border-white/10 pt-5 mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-300">
            <span>Duoc UC — Sede Alameda</span>
            <span>Portal de Orientación Estudiantil Nexo360</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
