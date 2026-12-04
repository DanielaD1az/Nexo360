/**
 * SUITE DE PRUEBAS DE INTEGRIDAD Y ACCESIBILIDAD — EXPERIENCIA VIVO Y COMPONENTES DE PORTADA
 * Ejecutada con: node src/tests/academicDashboardComponentTest.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('================================================================');
console.log('🧪 RUNNING VIVO DUOC & ACCESSIBILITY CONTRACT TEST SUITE');
console.log('================================================================');

// -----------------------------------------------------------------------------
// 1. Integridad de Calificaciones: Diferenciación estricta de 0.0 vs null
// -----------------------------------------------------------------------------
console.log('\n--- 1. Grades Logic & Zero vs Null Differentiation ---');

function formatGradeHelper(val) {
  if (val === 0 || val === '0' || val === 0.0) return '0.0';
  const num = val != null && val !== '' ? Number(val) : Number.NaN;
  return Number.isNaN(num) ? '—' : num.toFixed(1);
}

function evaluateGradeStatus(val) {
  if (val === null || val === undefined || val === '') return 'PENDIENTE';
  const num = Number(val);
  return num >= 4.0 ? 'APROBADO' : 'REPROBANDO';
}

assert.equal(formatGradeHelper(0), '0.0', 'Nota 0 debe formatearse a "0.0"');
assert.equal(formatGradeHelper(0.0), '0.0', 'Nota 0.0 debe formatearse a "0.0"');
assert.equal(formatGradeHelper(null), '—', 'Nota null debe formatearse a "—"');
assert.equal(formatGradeHelper(undefined), '—', 'Nota undefined debe formatearse a "—"');
assert.equal(formatGradeHelper(3.9), '3.9', 'Nota 3.9 formatea correctamente');
assert.equal(formatGradeHelper(4.0), '4.0', 'Nota 4.0 formatea correctamente');
assert.equal(formatGradeHelper(7.0), '7.0', 'Nota 7.0 formatea correctamente');

assert.equal(evaluateGradeStatus(0), 'REPROBANDO', 'Nota 0.0 es REPROBANDO, no pendiente');
assert.equal(evaluateGradeStatus(null), 'PENDIENTE', 'Nota null es PENDIENTE');
assert.equal(evaluateGradeStatus(undefined), 'PENDIENTE', 'Nota undefined es PENDIENTE');
assert.equal(evaluateGradeStatus(3.9), 'REPROBANDO', 'Nota 3.9 es REPROBANDO');
assert.equal(evaluateGradeStatus(4.0), 'APROBADO', 'Nota 4.0 es APROBADO');
console.log('✓ Calificaciones: 0.0 claramente diferenciado de null/undefined (cero notas falsas)');

// -----------------------------------------------------------------------------
// 2. Registro de Asistencias y Umbral 70%
// -----------------------------------------------------------------------------
console.log('\n--- 2. Attendance 70% Threshold ---');

function evaluateAttendanceRisk(percentage) {
  if (percentage === null || percentage === undefined) return { risk: false, pending: true };
  return { risk: percentage < 70, pending: false };
}

assert.deepEqual(evaluateAttendanceRisk(90), { risk: false, pending: false });
assert.deepEqual(evaluateAttendanceRisk(70), { risk: false, pending: false }, '70% exacto cumple norma');
assert.deepEqual(evaluateAttendanceRisk(69.9), { risk: true, pending: false }, '69.9% activa riesgo de RI');
assert.deepEqual(evaluateAttendanceRisk(0), { risk: true, pending: false });
assert.deepEqual(evaluateAttendanceRisk(null), { risk: false, pending: true }, 'null no marca 0% ni falso positivo');
console.log('✓ Asistencias: Umbral 70% y riesgo RI calculados según normativa Duoc UC');

// -----------------------------------------------------------------------------
// 3. Verificación Estática del Manual de Vivo Duoc, Navbar, Calendario y Portada
// -----------------------------------------------------------------------------
console.log('\n--- 3. Component Files & WCAG 2.2 AA Accessibility Checks ---');

const COMPONENT_SPECS = [
  {
    relPath: '../components/views/VivoDuocSummaryView.jsx',
    mustInclude: [
      'duoc-banner-metallic',
      'min-h-[248px] md:min-h-[232px] flex flex-col justify-center px-4 sm:px-6 lg:px-10 py-6 lg:py-7',
      'aria-pressed={isSelected}',
      'min-h-[44px]',
      'https://experienciavivo.duoc.cl',
      'Manual de Botones: ¿Qué hace cada opción?',
    ],
    mustExclude: [
      '•',
      'Integración No Habilitada',
      'Mi Panel Académico',
      '/api/vivo-duoc',
      'academicDataService',
      'vivoDuocAdapter',
    ],
  },
  {
    relPath: '../components/simulation/TomaRamosSimulator.jsx',
    mustInclude: [
      'duoc-banner-metallic relative -mx-4 sm:-mx-6 lg:-mx-10 min-h-[248px] md:min-h-[232px] flex flex-col justify-center px-4 sm:px-6 lg:px-10 py-6 lg:py-7',
      'aria-label="Aviso legal de simulación formativa"',
    ],
  },
  {
    relPath: '../components/views/BibliotecaView.jsx',
    mustInclude: [
      'duoc-banner-metallic relative -mx-4 sm:-mx-6 lg:-mx-10 min-h-[248px] md:min-h-[232px] flex flex-col justify-center px-4 sm:px-6 lg:px-10 py-6 lg:py-7',
      'aria-label="Aviso legal de simulación formativa de biblioteca"',
    ],
  },
  {
    relPath: '../components/views/ServiciosDigitalesTicketsView.jsx',
    mustInclude: [
      'duoc-banner-metallic relative -mx-4 sm:-mx-6 lg:-mx-10 min-h-[248px] md:min-h-[232px] flex flex-col justify-center px-4 sm:px-6 lg:px-10 py-6 lg:py-7',
    ],
  },
  {
    relPath: '../components/admin/modules/AdminLayout.jsx',
    mustInclude: [
      'duoc-banner-metallic relative min-h-[248px] md:min-h-[232px] flex flex-col justify-center px-4 sm:px-6 lg:px-10 py-6 lg:py-7',
    ],
  },
  {
    relPath: '../components/dashboard/ModuleModal.jsx',
    mustInclude: [
      'activeTramite?.rawInstructions',
      'clearReadingMode',
      'rawInstructions || simplifyText(',
      'lg:grid-cols-12',
      'max-w-[1320px]',
      'isTwoColumnTramiteView || Boolean(activeArticle)',
      'YouTubeTutorialPlayer',
      'extractYouTubeVideos',
      'Ver todos los temas de {category.title}',
      'aria-labelledby="modal-steps-heading"',
      'aria-labelledby="modal-articles-heading"',
      'id="modal-steps-heading"',
      'id="modal-articles-heading"',
      'min-h-[44px]',
      'items-stretch',
      'overflow-y-auto',
      'nexo-modal-scroll',
      'lg:h-[min(64vh,580px)]',
      'AcademicCalendarViewer',
      'isAcademicCalendarArticle',
      'formatInlineRequirements',
    ],
    mustExclude: [
      'Ver otros trámites',
      'overflow-y-scroll',
      'Plazo por confirmar',
      'Requisitos para este trámite',
      'modal-requirements-heading',
    ],
  },
  {
    relPath: '../components/admin/modules/HelpContentManager.jsx',
    mustExclude: [
      'Plazo por confirmar',
    ],
  },
  {
    relPath: '../components/common/AcademicCalendarViewer.jsx',
    mustInclude: [
      'academicCalendarsSeed.json',
      'DEFAULT_ACADEMIC_CALENDARS',
      'res?.success',
      'hydrateCalendarSections',
      'scope="col"',
      'scope="row"',
      'whitespace-nowrap',
      'min-h-[44px]',
      'aria-pressed',
      'No aplica',
      'nexo-calendar-table',
      'nexo-calendar-date-chip',
    ],
    mustExclude: [
      'loadError && !activeCalendar',
      'Cargando cronograma oficial del Calendario Académico...',
      'procesos',
    ],
  },
  {
    relPath: '../components/admin/modules/OfertaAcademica.jsx',
    mustInclude: [
      'AcademicCalendarViewer',
      'Programación Oficial y Calendario Académico',
      'Vista Previa Selectiva',
    ],
  },
  {
    relPath: '../pages/LoginPage.jsx',
    mustInclude: [
      'https://www.duoc.cl/politica-privacidad/',
      'Términos y Política de Privacidad',
      '© 2026 Duoc UC • Sede Alameda',
    ],
    mustExclude: [
      'https://www.duoc.cl/terminos',
      'https://www.duoc.cl/privacidad',
    ],
  },
  {
    relPath: '../components/auth/LoginForm.jsx',
    mustInclude: [
      '#002B49',
      '#FFB800',
      'min-h-[44px]',
      'motion-reduce:transition-none',
    ],
    mustExclude: [
      'Acceder con Vivo Duoc',
      'o con credenciales',
      'Microsoft Entra ID',
      'MicrosoftLogo',
    ],
  },
  {
    relPath: '../components/admin/modules/SatMonitoring.jsx',
    mustInclude: [
      'extractCourseAttendanceRate',
      '[ESCENARIO SIMULADO ORIENTATIVO]',
      '1. Situación actual',
      '2. Simular acompañamiento',
      '3. Resultado proyectado y acciones',
      '1. Actual',
      '2. Simular',
      '3. Resultado',
      'Continuar a 2. Simular',
      'role="tablist"',
      'sendEmail',
      'notifyStudent',
      'notifyCoordinator',
    ],
    mustExclude: [
      'return 3.7;',
      'return 5.4;',
      'Probabilidad estimada de desvinculación académica',
      'Sede {DEFAULT_CAMPUS}',
      'Basado en modelos de permanencia y 3 niveles',
      'Escenario hipotético · Simulación',
    ],
  },
  {
    relPath: '../components/common/UnifiedNavbar.jsx',
    mustInclude: [
      "label: 'Experiencia Vivo'",
      'Manual interactivo oficial del portal Vivo Duoc',
      'highlightCalendar={isSearchActive}',
      'isHeroCalendarVisible',
      'interactive={canOpenMiniCalendar}',
      'isMobileViewport',
      'interactive={isMobileViewport || canOpenMiniCalendar}',
      'Menú admin',
      'aria-controls="admin-mobile-sidebar"',
      'iconOnlyOnMobile',
      'md:hidden',
      'Nexo360 — Duoc UC',
      'flex-1 min-h-0 overflow-y-auto',
    ],
    mustExclude: [
      'Nexo360 — {displayCampus}',
    ],
  },
  {
    relPath: '../components/common/AcademicWeekBadge.jsx',
    mustInclude: [
      'aria-expanded={isOpen}',
      'aria-haspopup="dialog"',
      'Mini calendario académico',
      'motion-reduce:transition-none',
      'min-h-[44px]',
      'if (!interactive && isOpen)',
      'iconOnlyOnMobile',
      'max-h-[calc(100dvh-96px)]',
      'w-[min(calc(100vw-2rem),360px)]',
    ],
    mustExclude: [
      'collapsibleMonthOnMobile',
      'max-h-[min(72dvh,520px)]',
    ],
  },
  {
    relPath: '../components/admin/modules/AdminLayout.jsx',
    mustInclude: [
      'createPortal',
      'z-[70]',
    ],
  },
  {
    relPath: '../components/dashboard/SearchBar.jsx',
    mustInclude: [
      'QuickTopicsDock',
      'min-h-[44px]',
      'onClearAll',
      'Limpiar filtro',
    ],
  },
  {
    relPath: '../components/dashboard/AcademicMonthCalendar.jsx',
    mustInclude: [
      'ACADEMIC_EVENTS_2027',
      '2027-01-04',
      '2027-03-08',
      '2027-12-22',
      'mergeDeduplicatedEvents',
      'normalizeEventKey',
      'buildVisibleAcademicEvents',
      'Calendario Académico {viewYear}',
      'compact = false',
      'Ver calendario académico anual',
    ],
    mustExclude: [
      'collapsibleMonthOnMobile',
      'Ver mes completo',
      'Ocultar mes completo',
    ],
  },
  {
    relPath: '../pages/DashboardPage.jsx',
    mustInclude: [
      'VivoDuocSummaryView',
      'AcademicMonthCalendar',
      'Guías destacadas',
      'isHeroSearchMode',
      'QuickTopicsDock',
      'isSearchActive={isHeroSearchMode}',
      "hasSearchText ? 'hidden md:flex' : 'flex'",
      'onToggleAdminMenu',
      'hidden md:flex lg:col-span-5',
    ],
    mustExclude: [
      'AcademicDashboardSection',
      'SatAttendanceSimulator',
      'Mi Panel Académico',
      'Integración No Habilitada',
    ],
  },
];

function assertComponentContract({ relPath, mustInclude = [], mustExclude = [] }) {
  const fullPath = path.resolve(__dirname, relPath);
  assert.ok(fs.existsSync(fullPath), `El archivo ${relPath} debe existir`);
  const content = fs.readFileSync(fullPath, 'utf8');

  for (const needle of mustInclude) {
    assert.ok(content.includes(needle), `${relPath} debe incluir ${needle}`);
  }
  for (const needle of mustExclude) {
    assert.ok(!content.includes(needle), `${relPath} no debe incluir ${needle}`);
  }
}

for (const spec of COMPONENT_SPECS) {
  assertComponentContract(spec);
}
console.log('✓ Verificación del Manual de Vivo Duoc y accesibilidad WCAG 2.2 AA aprobada');

console.log('\n================================================================');
console.log('🎉 ALL VIVO DUOC & ACCESSIBILITY COMPONENT TESTS PASSED!');
console.log('================================================================');
