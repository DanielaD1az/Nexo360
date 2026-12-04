import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  GraduationCap,
  Search,
  ShieldCheck,
  X,
  Brain,
  ClipboardList,
  Clock,
  ChevronRight,
} from 'lucide-react';
import { api } from '@services/api';
import { useAuth } from '@context/AuthContext';
import {
  DEFAULT_CAMPUS,
  matchesRutQuery,
} from '@utils/studentUtils';
import { explainPredictiveRisk } from '@utils/satUtils';
import { ExplainabilityPanel } from './ExplainabilityPanel';
import { StudentDetailModal } from '@components/admin/StudentDetailModal';
import { ADMIN_THEME } from '@components/admin/adminTheme';
import { Button } from '@components/ui/Button';

export { StudentDetailModal };

const STUDENT_STATUS_FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'activo', label: 'Activos' },
  { id: 'desercion', label: 'Deserción' },
  { id: 'titulado', label: 'Titulados' },
  { id: 'paedis', label: 'Solo PAEDIS' },
];

const CARRERA_FILTERS = [
  { id: 'INGENIERÍA EN INFORMÁTICA', label: 'Ingeniería en Informática' },
  { id: 'INGENIERÍA EN INFRAESTRUCTURA TECNOLÓGICA', label: 'Ing. en Infraestructura Tecnológica' },
  { id: 'INGENIERÍA EN INFRAEST. Y PLATAFORMAS TECN.', label: 'Ing. en Infraest. y Plataformas Tecn.' },
  { id: 'ANALISTA PROGRAMADOR COMPUTACIONAL', label: 'Analista Programador' },
];

const TRAFFIC_LIGHT_COLOR_MAP = {
  rojo: 'red',
  amarillo: 'yellow',
};

const hasDigit = (str) => {
  if (!str) return false;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c >= 48 && c <= 57) return true;
  }
  return false;
};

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

function getDirectoryInitials(fullName = '') {
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'US';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function StudentTableRow({ student, isSelected, onClick, onExplain, interventionsCount = 0, getVoiceProps }) {
  const studentSede = student.campus || student.sede || DEFAULT_CAMPUS;
  const studentName = student.fullName || student.nombre || 'Usuario';
  const isStaff = isStaffOrAdministrativeRole(student.role);
  const pred = student.prediction || explainPredictiveRisk(student);
  const fallbackTraffic = explainPredictiveRisk(student);
  const effectiveTraffic = pred.trafficLight || fallbackTraffic.trafficLight || 'neutral';
  const effectiveKey =
    effectiveTraffic === 'red' ? 'rojo' : effectiveTraffic === 'yellow' ? 'amarillo' : effectiveTraffic === 'neutral' ? 'sin_datos' : 'verde';
  const trafficColor = TRAFFIC_LIGHT_COLOR_MAP[effectiveKey] || (effectiveKey === 'sin_datos' ? 'neutral' : 'green');
  const hasAttendance = student.attendanceRate !== undefined && student.attendanceRate !== null && Number.isFinite(Number(student.attendanceRate));
  const attValue = hasAttendance ? Number(student.attendanceRate) : null;

  const barColor =
    attValue === null
      ? 'bg-slate-300'
      : attValue < 70
        ? 'bg-rose-600'
        : attValue < 75
          ? 'bg-amber-500'
          : 'bg-emerald-600';

  return (
    <tr
      className={`transition-colors ${
        isSelected ? 'bg-slate-100/90' : 'hover:bg-slate-50/70'
      }`}
    >
      <td className={ADMIN_THEME.tableCell}>
        <div className="flex items-center gap-3 min-w-[200px]">
          <div
            className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-[#001B2E] font-bold text-xs flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            {getDirectoryInitials(studentName)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={onClick}
                {...getVoiceProps(`Ver ficha de ${studentName}`)}
                className="font-bold text-[#001B2E] text-sm hover:underline text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold rounded"
              >
                {student.fullName || student.nombre}
              </button>
              {!isStaff && student.isPaedis && (
                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-purple-50 text-purple-900 border border-purple-200">
                  PAEDIS
                </span>
              )}
            </div>
            <span className="text-xs text-slate-500 block truncate max-w-[260px]">
              {studentSede} — {isStaff ? student.email : (student.career || 'Ingeniería en Informática')}
            </span>
          </div>
        </div>
      </td>

      {isStaff ? (
        <>
          <td className={ADMIN_THEME.tableCell}>
            <span className="text-xs font-semibold text-slate-800">
              {student.roleLabel || student.role || 'Administrativo'}
            </span>
          </td>
          <td className={ADMIN_THEME.tableCell}>
            <span className="font-mono text-xs font-medium text-slate-700">
              {student.rut || '—'}
            </span>
          </td>
          <td className={ADMIN_THEME.tableCell}>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              {student.academicStatus || 'Activo'}
            </span>
          </td>
        </>
      ) : (
        <>
          <td className={ADMIN_THEME.tableCell}>
            <div className="flex flex-col items-start gap-1">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${
                  student.academicStatus === 'desercion'
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : student.academicStatus === 'titulado'
                      ? 'bg-amber-50 text-amber-900 border-amber-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {student.academicStatus || 'activo'}
              </span>
              {interventionsCount > 0 && (
                <span className="text-[11px] font-medium text-slate-500">
                  Bitácora: {interventionsCount}
                </span>
              )}
            </div>
          </td>
          <td className={ADMIN_THEME.tableCell}>
            {attValue !== null ? (
              <div className="w-36 space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`text-sm font-extrabold tabular-nums ${
                      attValue < 70
                        ? 'text-rose-700'
                        : attValue < 75
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {attValue}%
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">mín. 70%</span>
                </div>
                <div className="relative w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${Math.min(100, Math.max(0, attValue))}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-800/70"
                    style={{ left: '70%' }}
                    aria-hidden="true"
                  />
                </div>
              </div>
            ) : (
              <span className="text-xs text-slate-500">Sin datos, mín. 70%</span>
            )}
          </td>
          <td className={ADMIN_THEME.tableCell}>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                trafficColor === 'red'
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : trafficColor === 'yellow'
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : trafficColor === 'neutral'
                      ? 'bg-slate-100 text-slate-700 border-slate-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              {effectiveTraffic === 'red' ? 'Alto' : effectiveTraffic === 'yellow' ? 'Medio' : effectiveTraffic === 'neutral' ? 'Sin datos' : 'Bajo'}
            </span>
          </td>
        </>
      )}

      <td className={`${ADMIN_THEME.tableCell} text-right`}>
        <div className="inline-flex items-center justify-end gap-2">
          {!isStaff && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onExplain(student);
              }}
              {...getVoiceProps('Explicabilidad predictiva de ' + studentName)}
              className="text-xs text-slate-700 hover:text-[#001B2E]"
            >
              <Brain className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Explicar</span>
            </Button>
          )}
          <button
            type="button"
            onClick={onClick}
            {...getVoiceProps('Ver ficha de ' + studentName)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#001B2E] font-semibold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
          >
            <span>Ver ficha</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          </button>
        </div>
      </td>
    </tr>
  );
}

export const StudentDirectory = ({
  students = [],
  isLoading,
  onRefresh,
  isAdmin,
  getVoiceProps,
  announce,
}) => {
  const { user } = useAuth();
  const userRole = (user?.role || '').toLowerCase();
  const isCoordinatorRole = userRole === 'coordinador_paedis';

  const [userSegment, setUserSegment] = useState('students');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterSede, setFilterSede] = useState('all');
  const [filterYear, setFilterYear] = useState('all');
  const [filterCareer, setFilterCareer] = useState('all');
  const [selectedStudentKey, setSelectedStudentKey] = useState(null);
  const [modalInitialView, setModalInitialView] = useState('ficha');
  const [statusFeedback, setStatusFeedback] = useState(null);
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [interventionsByStudent, setInterventionsByStudent] = useState({});
  const [isLoadingInterventions, setIsLoadingInterventions] = useState(false);

  const SEDE_FILTERS = useMemo(() => {
    const sedes = new Set();
    students.forEach((s) => {
      const sede = (s.campus || s.sede || '').toUpperCase().trim();
      if (sede) sedes.add(sede);
    });
    return [{ id: 'all', label: 'Todas' }, ...Array.from(sedes).sort((a, b) => a.localeCompare(b)).map((s) => ({ id: s, label: s }))];
  }, [students]);

  const YEAR_FILTERS = useMemo(() => [{ id: 'all', label: 'Todos' }], []);
  const [isExplainabilityOpen, setIsExplainabilityOpen] = useState(false);
  const [explainabilityStudent, setExplainabilityStudent] = useState(null);
  const [explainabilityPrediction, setExplainabilityPrediction] = useState(null);

  const studentUsers = useMemo(
    () => students.filter((s) => !isStaffOrAdministrativeRole(s.role)),
    [students]
  );

  const staffUsers = useMemo(
    () => students.filter((s) => isStaffOrAdministrativeRole(s.role)),
    [students]
  );

  const activeSourceList = userSegment === 'staff' ? staffUsers : studentUsers;

  const filteredStudents = useMemo(
    () =>
      activeSourceList
        .filter((s) => {
          const q = searchTerm.toLowerCase().trim();
          if (!q) return true;
          const name = (s.fullName || s.nombre || '').toLowerCase();
          const sede = (s.campus || s.sede || '').toLowerCase();
          const email = (s.email || '').toLowerCase();
          const role = (s.roleLabel || s.role || '').toLowerCase();
          const hasDigitQuery = hasDigit(searchTerm);
          return (
            name.includes(q) ||
            sede.includes(q) ||
            email.includes(q) ||
            role.includes(q) ||
            (hasDigitQuery && matchesRutQuery(s.rut, searchTerm))
          );
        })
        .filter((s) => {
          if (userSegment === 'staff') return true;
          if (filterStatus === 'paedis') {
            return Boolean(s.isPaedis) || s.role === 'estudiante_paedis';
          }
          if (filterStatus !== 'all') {
            return s.academicStatus === filterStatus;
          }
          return true;
        })
        .filter((s) => {
          if (filterSede === 'all') return true;
          const sede = (s.campus || s.sede || '').toUpperCase();
          return sede === filterSede;
        })
        .filter((s) => {
          if (userSegment === 'staff' || filterCareer === 'all') return true;
          const career = (s.career || s.carrera || '').toUpperCase();
          return career === filterCareer;
        })
        .filter((s) => {
          if (filterYear === 'all') return true;
          const studentYear = s.year || s.nivel || s.ano || '';
          return String(studentYear) === String(filterYear);
        })
        .sort((a, b) => {
          const nameA = (a.fullName || a.nombre || a.email || '').trim();
          const nameB = (b.fullName || b.nombre || b.email || '').trim();
          const cmp = nameA.localeCompare(nameB, 'es', { sensitivity: 'base' });
          return cmp !== 0 ? cmp : (a.rut || '').localeCompare(b.rut || '');
        }),
    [activeSourceList, userSegment, searchTerm, filterStatus, filterSede, filterCareer, filterYear]
  );

  const selectedStudent = useMemo(() => {
    if (!selectedStudentKey) return null;
    return (
      filteredStudents.find((s) => (s._id || s.id || s.email) === selectedStudentKey) ||
      activeSourceList.find((s) => (s._id || s.id || s.email) === selectedStudentKey) ||
      null
    );
  }, [selectedStudentKey, filteredStudents, activeSourceList]);

  // Cargar intervenciones persistidas desde la base de datos cuando se selecciona un estudiante
  useEffect(() => {
    if (!selectedStudentKey || !selectedStudent || isStaffOrAdministrativeRole(selectedStudent.role)) {
      return;
    }
    let mounted = true;
    const loadInterventions = async () => {
      setIsLoadingInterventions(true);
      try {
        const res = await api.getStudentInterventions(selectedStudentKey);
        if (!mounted) return;
        const list = res?.interventions || res?.data || [];
        if (res?.success && Array.isArray(list)) {
          setInterventionsByStudent((prev) => ({ ...prev, [selectedStudentKey]: list }));
        }
      } catch {
        // Silencioso si el backend aún no tiene registros o endpoint no responde
      } finally {
        if (mounted) setIsLoadingInterventions(false);
      }
    };
    void loadInterventions();
    return () => {
      mounted = false;
    };
  }, [selectedStudentKey, selectedStudent]);

  const handleStatusChange = useCallback(async (targetStudent, nextStatus) => {
    try {
      setIsSavingStatus(true);
      const id = targetStudent._id || targetStudent.id || targetStudent.email;
      const res = await api.updateStudentStatus(id, nextStatus, `Actualizado desde directorio (${nextStatus})`);
      if (res?.success) {
        setStatusFeedback({ type: 'success', text: `Estado de ${targetStudent.fullName || targetStudent.nombre} actualizado a "${nextStatus}".` });
        announce(`Estado académico actualizado a ${nextStatus}.`, 'polite');
        await onRefresh?.();
      } else {
        setStatusFeedback({ type: 'error', text: res?.message || 'No se pudo actualizar el estado.' });
      }
    } catch (err) {
      setStatusFeedback({ type: 'error', text: err.message || 'Error al actualizar el estado académico.' });
    } finally {
      setIsSavingStatus(false);
    }
  }, [announce, onRefresh]);

  const handleDeleteUser = useCallback(async (targetUser) => {
    const label = targetUser.fullName || targetUser.nombre || targetUser.email;
    if (!window.confirm(`¿Eliminar permanentemente a "${label}" de la base de datos?`)) return;
    try {
      const id = targetUser._id || targetUser.id || targetUser.email;
      const res = await api.deleteStudent(id);
      if (res?.success) {
        setSelectedStudentKey(null);
        setStatusFeedback({ type: 'success', text: `Usuario "${label}" eliminado correctamente.` });
        announce(`Usuario ${label} eliminado.`, 'polite');
        await onRefresh?.();
      } else {
        setStatusFeedback({ type: 'error', text: res?.message || 'Error al eliminar usuario.' });
      }
    } catch (err) {
      setStatusFeedback({ type: 'error', text: err.message || 'Error de conexión al eliminar usuario.' });
    }
  }, [announce, onRefresh]);

  const handleOpenExplainability = useCallback((student) => {
    const key = student._id || student.id || student.email;
    setSelectedStudentKey(key);
    setModalInitialView('explicabilidad');
    announce('Abriendo explicabilidad predictiva para ' + (student.fullName || student.nombre), 'polite');
  }, [announce]);

  const handleExecuteAction = useCallback(async (nba, student) => {
    const studentId = student?._id || student?.id || student?.email;
    if (!studentId) return;

    const actionTitle = nba?.title || nba?.action || 'Acompañamiento tutorial';
    const actionCategory = nba?.triggeredRule || nba?.category || 'SEGUIMIENTO_SAT';
    const notes =
      nba?.notes ||
      (nba?.action && nba?.title && nba.action !== nba.title
        ? nba.action
        : `Prioridad ${nba?.priority || 1}, SLA ${nba?.slaHours || 48}h`);

    setStatusFeedback(null);

    try {
      const res = await api.createStudentIntervention(studentId, {
        actionTitle,
        actionCategory,
        notes,
      });

      if (!res || res.success === false) {
        const errMsg = res?.message || 'No se pudo registrar la intervención en la bitácora interna.';
        setStatusFeedback({ type: 'error', text: errMsg });
        announce(errMsg, 'assertive');
        return;
      }

      const created = res.intervention || {
        _id: `int-${Date.now()}`,
        actionTitle,
        actionCategory,
        notes,
        status: 'REGISTRADA',
        externalDerivationPerformed: false,
        createdAt: new Date().toISOString(),
      };

      setInterventionsByStudent((prev) => ({
        ...prev,
        [studentId]: [created, ...(prev[studentId] || [])],
      }));

      const honestMessage =
        'Intervención registrada en bitácora interna de seguimiento (requiere gestión manual del responsable asignado).';
      setStatusFeedback({ type: 'success', text: honestMessage });
      announce(honestMessage, 'polite');
    } catch (err) {
      const errMsg = err?.message || 'Error de conexión al registrar la intervención en bitácora.';
      setStatusFeedback({ type: 'error', text: errMsg });
      announce(errMsg, 'assertive');
    }
  }, [announce]);

  const selectedInterventions = useMemo(() => {
    if (!selectedStudentKey) return [];
    if (Array.isArray(interventionsByStudent[selectedStudentKey])) {
      return interventionsByStudent[selectedStudentKey];
    }
    return Array.isArray(selectedStudent?.interventions) ? selectedStudent.interventions : [];
  }, [selectedStudentKey, interventionsByStudent, selectedStudent]);

  return (
    <>
      <section aria-labelledby="students-directory-title" className="animate-fade-in-up space-y-5">
        {statusFeedback && (
          <div
            role={statusFeedback.type === 'error' ? 'alert' : 'status'}
            aria-live={statusFeedback.type === 'error' ? 'assertive' : 'polite'}
            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-bold ${statusFeedback.type === 'success' ? 'bg-emerald-50 border-emerald-300 text-emerald-950' : 'bg-rose-50 border-rose-300 text-rose-950'}`}
          >
            <span>{statusFeedback.text}</span>
            <button type="button" onClick={() => setStatusFeedback(null)} className="p-1 text-neutral-500 hover:text-neutral-900" aria-label="Cerrar notificación">
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Header & Segment Selector */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <span className={ADMIN_THEME.pageKicker}>
              Directorio de usuarios — {DEFAULT_CAMPUS}
            </span>
            <h2 id="students-directory-title" className={ADMIN_THEME.moduleTitle}>
              Estudiantes y usuarios ({filteredStudents.length})
            </h2>
            <p className={ADMIN_THEME.moduleSubtitle}>
              {userSegment === 'staff'
                ? 'Funcionarios, docentes, coordinación PAEDIS y administradores. Selecciona una fila para ver su ficha.'
                : 'Selecciona un estudiante para abrir su ficha completa con asistencia, semáforo predictivo y bitácora interna.'}
            </p>
          </div>

          <div
            role="group"
            aria-label="Tipo de usuarios registrados"
            className="inline-flex items-center p-1 bg-white border border-slate-200 rounded-lg gap-1 self-start lg:self-auto shrink-0"
          >
            <Button
              variant={userSegment === 'students' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => { setUserSegment('students'); setSelectedStudentKey(null); }}
              aria-pressed={userSegment === 'students'}
              {...getVoiceProps('Ver estudiantes registrados')}
              className="min-h-[38px] px-3.5 rounded-md text-xs font-bold"
            >
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
              <span>Estudiantes ({studentUsers.length})</span>
            </Button>
            <Button
              variant={userSegment === 'staff' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => { setUserSegment('staff'); setSelectedStudentKey(null); }}
              aria-pressed={userSegment === 'staff'}
              {...getVoiceProps('Ver administrativos registrados')}
              className="min-h-[38px] px-3.5 rounded-md text-xs font-bold"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Administrativos ({staffUsers.length})</span>
            </Button>
          </div>
        </div>

        {/* Bitácora interna de intervenciones persistidas para el estudiante seleccionado */}
        {selectedStudent && !isStaffOrAdministrativeRole(selectedStudent.role) && (
          <div className={`${ADMIN_THEME.cardSurface} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#002B49]" aria-hidden="true" />
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Bitácora Interna de Intervenciones — {selectedStudent.fullName || selectedStudent.nombre}
                </h3>
              </div>
              <span className="text-xs font-medium text-amber-900">
                Gestión manual requerida (sin derivación automática externa)
              </span>
            </div>

            {isLoadingInterventions ? (
              <p className="text-xs text-slate-500">Cargando intervenciones registradas...</p>
            ) : selectedInterventions.length === 0 ? (
              <p className="text-xs text-slate-500">
                No existen intervenciones registradas en bitácora interna para este estudiante.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 border-y border-slate-200">
                {selectedInterventions.map((item, idx) => (
                  <li
                    key={item._id || item.id || `${item.actionTitle}-${idx}`}
                    className="py-3 px-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className="text-slate-900">{item.actionTitle}</strong>
                        <span className="text-[11px] font-semibold text-slate-700">({item.status || 'REGISTRADA'})</span>
                      </div>
                      {item.notes && <p className="text-slate-600">{item.notes}</p>}
                      {(item.responsibleName || item.responsibleEmail) && (
                        <p className="text-[11px] text-slate-500">
                          Responsable asignado: {item.responsibleName || item.responsibleEmail}
                        </p>
                      )}
                    </div>
                    {item.createdAt && (
                      <span className="text-[11px] text-slate-500 inline-flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {new Date(item.createdAt).toLocaleDateString('es-CL')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Contenedor blanco de filtros, buscador y tabla */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 sm:p-5 space-y-4 border-b border-slate-200">
            {/* Search Bar + Selects */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={userSegment === 'staff' ? 'Buscar administrativo por nombre, correo, rol o sede...' : 'Buscar estudiante por nombre, RUT, correo o sede...'}
                  aria-label="Buscar usuario por nombre, RUT o sede"
                  {...getVoiceProps('Buscar usuario por nombre, RUT o sede')}
                  className={`w-full pl-10 pr-4 ${ADMIN_THEME.controlInput}`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="student-filter-sede" className={`${ADMIN_THEME.cardLabel} hidden sm:block`}>Sede:</label>
                  <select
                    id="student-filter-sede"
                    value={filterSede}
                    onChange={(e) => setFilterSede(e.target.value)}
                    {...getVoiceProps('Filtrar usuarios por sede')}
                    className={`${ADMIN_THEME.controlInput} cursor-pointer`}
                    aria-label="Filtrar usuarios por sede"
                  >
                    {SEDE_FILTERS.map((f) => (
                      <option key={f.id} value={f.id}>{f.label}</option>
                    ))}
                  </select>
                </div>

                {userSegment === 'students' && (
                  <>
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="student-filter-career" className={`${ADMIN_THEME.cardLabel} hidden sm:block`}>Carrera:</label>
                      <select
                        id="student-filter-career"
                        value={filterCareer}
                        onChange={(e) => setFilterCareer(e.target.value)}
                        {...getVoiceProps('Filtrar estudiantes por carrera')}
                        className={`${ADMIN_THEME.controlInput} cursor-pointer`}
                        aria-label="Filtrar estudiantes por carrera"
                      >
                        <option value="all">Todas las carreras</option>
                        {CARRERA_FILTERS.map((f) => (
                          <option key={f.id} value={f.id}>{f.label}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <label htmlFor="student-filter-year" className={`${ADMIN_THEME.cardLabel} hidden sm:block`}>Año:</label>
                      <select
                        id="student-filter-year"
                        value={filterYear}
                        onChange={(e) => setFilterYear(e.target.value)}
                        {...getVoiceProps('Filtrar estudiantes por año')}
                        className={`${ADMIN_THEME.controlInput} cursor-pointer`}
                        aria-label="Filtrar estudiantes por año"
                      >
                        {YEAR_FILTERS.map((f) => (
                          <option key={f.id} value={f.id}>{f.label}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>
            </div>

            {userSegment === 'students' && (
              <div className="flex flex-wrap items-center gap-2 pt-1" role="group" aria-label="Filtrar por estado académico">
                <span className={`${ADMIN_THEME.cardLabel} hidden sm:block`}>Estado:</span>
                <div className="flex flex-wrap gap-1.5">
                  {STUDENT_STATUS_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilterStatus(f.id)}
                      aria-pressed={filterStatus === f.id}
                      {...getVoiceProps('Filtrar estudiantes por estado: ' + f.label)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold ${
                        filterStatus === f.id
                          ? 'bg-[#001B2E] text-white border-[#001B2E]'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Tabla ordenada */}
          {isLoading ? (
            <div className="p-12 text-center text-slate-500 font-semibold space-y-2">
              <span className="animate-spin inline-block w-6 h-6 border-2 border-[#002B49] border-t-transparent rounded-full" aria-hidden="true" />
              <span className="block text-sm">Cargando usuarios registrados...</span>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              No se encontraron {userSegment === 'staff' ? 'administrativos' : 'estudiantes'} registrados con los criterios seleccionados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className={ADMIN_THEME.tableHeaderRow}>
                    <th scope="col" className={ADMIN_THEME.tableHeaderCell}>
                      {userSegment === 'staff' ? 'Funcionario' : 'Estudiante'}
                    </th>
                    <th scope="col" className={ADMIN_THEME.tableHeaderCell}>
                      {userSegment === 'staff' ? 'Rol' : 'Estado'}
                    </th>
                    <th scope="col" className={ADMIN_THEME.tableHeaderCell}>
                      {userSegment === 'staff' ? 'RUT' : 'Asistencia'}
                    </th>
                    <th scope="col" className={ADMIN_THEME.tableHeaderCell}>
                      {userSegment === 'staff' ? 'Cuenta' : 'Riesgo'}
                    </th>
                    <th scope="col" className={`${ADMIN_THEME.tableHeaderCell} text-right`}>Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredStudents.map((student) => {
                    const key = student._id || student.id || student.email;
                    const isSelected = selectedStudentKey === key;
                    const count = interventionsByStudent[key]?.length ?? student.interventions?.length ?? 0;
                    return (
                      <StudentTableRow
                        key={key}
                        student={student}
                        isSelected={isSelected}
                        interventionsCount={count}
                        onClick={() => {
                          setSelectedStudentKey(key);
                          setModalInitialView('ficha');
                        }}
                        onExplain={handleOpenExplainability}
                        getVoiceProps={getVoiceProps}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Selected User Detail Modal */}
        {selectedStudentKey && (
          <StudentDetailModal
            isOpen={true}
            onClose={() => setSelectedStudentKey(null)}
            student={selectedStudent}
            onExplain={handleOpenExplainability}
            onStatusChange={handleStatusChange}
            onDelete={handleDeleteUser}
            isAdmin={isAdmin}
            isCoordinator={isCoordinatorRole}
            isSavingStatus={isSavingStatus}
            getVoiceProps={getVoiceProps}
            announce={announce}
            onExecuteAction={handleExecuteAction}
            initialViewMode={modalInitialView}
          />
        )}

        {/* Explainability Panel */}
        <ExplainabilityPanel
          isOpen={isExplainabilityOpen}
          onClose={() => setIsExplainabilityOpen(false)}
          prediction={explainabilityPrediction}
          student={explainabilityStudent}
          onExecuteAction={handleExecuteAction}
          isCoordinator={isCoordinatorRole}
          isAdmin={isAdmin}
          getVoiceProps={getVoiceProps}
          announce={announce}
        />
      </section>
    </>
  );
};

export default StudentDirectory;
