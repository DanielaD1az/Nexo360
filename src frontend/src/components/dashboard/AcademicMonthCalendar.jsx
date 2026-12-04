import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  ArrowRight,
  CheckCircle2,
  CalendarDays,
} from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';
import { api } from '../../services/api';

/**
 * Hitos oficiales del Calendario Académico Duoc UC 2026 (Resolución Oficial Sede Alameda).
 * Garantizan renderizado inmediato, accesible y tolerante a fallos sin depender de latencia de red.
 */
export const ACADEMIC_EVENTS_2026 = [
  { date: '2026-01-05', title: 'Inicio Temporada Académica de Verano (TAV)', type: 'period' },
  { date: '2026-02-06', title: 'Término Temporada Académica de Verano (TAV)', type: 'deadline' },
  { date: '2026-02-09', title: 'Cierre de actas TAV', type: 'deadline' },
  { date: '2026-03-02', title: 'Inicio Semana Cero e inducción estudiantes 1° año', type: 'milestone' },
  { date: '2026-03-07', title: 'Término Semana Cero 1° año', type: 'milestone' },
  { date: '2026-03-09', title: 'Inicio oficial de clases regulares 1° Semestre', type: 'classes' },
  { date: '2026-04-11', title: 'Último día de renuncia de asignaturas 1° Semestre', type: 'deadline' },
  { date: '2026-05-28', title: 'Inicio Encuesta de Evaluación Docente 1° Semestre', type: 'survey' },
  { date: '2026-06-20', title: 'Término Encuesta de Evaluación Docente 1° Semestre', type: 'survey' },
  { date: '2026-07-04', title: 'Cierre de asistencias y registro de RI 1° Semestre', type: 'deadline' },
  { date: '2026-07-06', title: 'Inicio período de exámenes finales 1° Semestre', type: 'exams' },
  { date: '2026-07-21', title: 'Término de clases y exámenes 1° Semestre', type: 'classes' },
  { date: '2026-07-22', title: 'Cierre de actas finales 1° Semestre', type: 'deadline' },
  { date: '2026-07-23', title: 'Inicio Receso de Invierno institucional', type: 'recess' },
  { date: '2026-08-09', title: 'Término Receso de Invierno institucional', type: 'recess' },
  { date: '2026-08-03', title: 'Período de preparación académica 2° Semestre', type: 'milestone' },
  { date: '2026-08-10', title: 'Inicio oficial de clases regulares 2° Semestre', type: 'classes' },
  { date: '2026-09-12', title: 'Último día de renuncia de asignaturas 2° Semestre', type: 'deadline' },
  { date: '2026-10-26', title: 'Inicio Encuesta de Evaluación Docente 2° Semestre', type: 'survey' },
  { date: '2026-11-14', title: 'Término Encuesta de Evaluación Docente 2° Semestre', type: 'survey' },
  { date: '2026-12-05', title: 'Cierre de asistencias y registro de RI 2° Semestre', type: 'deadline' },
  { date: '2026-12-07', title: 'Inicio período de exámenes finales 2° Semestre', type: 'exams' },
  { date: '2026-12-22', title: 'Término de clases y exámenes 2° Semestre', type: 'classes' },
  { date: '2026-12-23', title: 'Cierre de actas finales 2° Semestre', type: 'deadline' },
];

/**
 * Hitos oficiales del Calendario Académico Duoc UC 2027 (Resolución N°17/2026 — Vicerrectoría Académica).
 */
export const ACADEMIC_EVENTS_2027 = [
  { date: '2027-01-04', title: 'Inicio Temporada Académica de Verano (TAV)', type: 'period' },
  { date: '2027-02-05', title: 'Término Temporada Académica de Verano (TAV)', type: 'deadline' },
  { date: '2027-02-08', title: 'Cierre de actas TAV', type: 'deadline' },
  { date: '2027-03-01', title: 'Inicio Semana Cero e inducción estudiantes 1° año', type: 'milestone' },
  { date: '2027-03-06', title: 'Término Semana Cero 1° año', type: 'milestone' },
  { date: '2027-03-08', title: 'Inicio oficial de clases regulares 1° Semestre', type: 'classes' },
  { date: '2027-04-10', title: 'Último día de renuncia de asignaturas 1° Semestre', type: 'deadline' },
  { date: '2027-05-24', title: 'Inicio Encuesta de Evaluación Docente 1° Semestre', type: 'survey' },
  { date: '2027-06-12', title: 'Término Encuesta de Evaluación Docente 1° Semestre', type: 'survey' },
  { date: '2027-07-03', title: 'Cierre de asistencias y registro de RI 1° Semestre', type: 'deadline' },
  { date: '2027-07-05', title: 'Inicio período de exámenes finales 1° Semestre', type: 'exams' },
  { date: '2027-07-20', title: 'Término de clases y exámenes 1° Semestre', type: 'classes' },
  { date: '2027-07-21', title: 'Cierre de actas finales 1° Semestre', type: 'deadline' },
  { date: '2027-07-22', title: 'Inicio Receso de Invierno institucional', type: 'recess' },
  { date: '2027-08-02', title: 'Período de preparación académica 2° Semestre', type: 'milestone' },
  { date: '2027-08-08', title: 'Término Receso de Invierno institucional', type: 'recess' },
  { date: '2027-08-09', title: 'Inicio oficial de clases regulares 2° Semestre', type: 'classes' },
  { date: '2027-09-11', title: 'Último día de renuncia de asignaturas 2° Semestre', type: 'deadline' },
  { date: '2027-10-25', title: 'Inicio Encuesta de Evaluación Docente 2° Semestre', type: 'survey' },
  { date: '2027-11-13', title: 'Término Encuesta de Evaluación Docente 2° Semestre', type: 'survey' },
  { date: '2027-12-04', title: 'Cierre de asistencias y registro de RI 2° Semestre', type: 'deadline' },
  { date: '2027-12-06', title: 'Inicio período de exámenes finales 2° Semestre', type: 'exams' },
  { date: '2027-12-21', title: 'Término de clases y exámenes 2° Semestre', type: 'classes' },
  { date: '2027-12-22', title: 'Cierre de actas finales 2° Semestre', type: 'deadline' },
];

function normalizeEventKey(ev) {
  const cleanTitle = String(ev?.title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${String(ev?.date || '').trim()}|${cleanTitle}`;
}

export function mergeDeduplicatedEvents(events) {
  const seen = new Set();
  const unique = [];
  for (const ev of events || []) {
    if (!ev?.date || !ev?.title) continue;
    const key = normalizeEventKey(ev);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(ev);
    }
  }
  return unique.sort((a, b) => a.date.localeCompare(b.date));
}

export const ACADEMIC_EVENTS = mergeDeduplicatedEvents([
  ...ACADEMIC_EVENTS_2026,
  ...ACADEMIC_EVENTS_2027,
]);

export function extractEventsFromCalendarDocs(calendars) {
  if (!Array.isArray(calendars)) return { events: [], coveredYears: new Set() };
  const dynamicEvents = [];
  const coveredYears = new Set();
  for (const cal of calendars) {
    if (!Array.isArray(cal?.sections) || cal.sections.length === 0) continue;
    let yearHasEvents = false;
    for (const sec of cal.sections) {
      for (const item of sec.items || []) {
        const desc = item.description;
        if (!desc) continue;
        for (const [periodKey, periodLabel] of [
          ['tav', 'TAV'],
          ['sem1', '1° Semestre'],
          ['sem2', '2° Semestre'],
        ]) {
          const cell = item[periodKey];
          if (!cell?.start) continue;
          yearHasEvents = true;
          const prefix = sec.id === 'feriados' ? '' : `${periodLabel}: `;
          if (cell.singleDate || !cell.end) {
            dynamicEvents.push({ date: cell.start, title: `${prefix}${desc}`, type: 'milestone' });
          } else {
            dynamicEvents.push({ date: cell.start, title: `Inicio — ${prefix}${desc}`, type: 'period' });
            dynamicEvents.push({ date: cell.end, title: `Término — ${prefix}${desc}`, type: 'deadline' });
          }
        }
      }
    }
    if (yearHasEvents && Number.isInteger(Number(cal.year))) {
      coveredYears.add(Number(cal.year));
    }
  }
  return { events: mergeDeduplicatedEvents(dynamicEvents), coveredYears };
}

export function buildVisibleAcademicEvents(fallbackEvents, remoteEvents, coveredYears) {
  const covered = coveredYears instanceof Set ? coveredYears : new Set(coveredYears || []);
  const remainingFallback = (fallbackEvents || []).filter(
    (ev) => !covered.has(Number.parseInt(String(ev.date || '').slice(0, 4), 10))
  );
  return mergeDeduplicatedEvents([...remainingFallback, ...(remoteEvents || [])]);
}

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAY_HEADERS = [
  { short: 'Lun', full: 'Lunes' },
  { short: 'Mar', full: 'Martes' },
  { short: 'Mié', full: 'Miércoles' },
  { short: 'Jue', full: 'Jueves' },
  { short: 'Vie', full: 'Viernes' },
  { short: 'Sáb', full: 'Sábado' },
  { short: 'Dom', full: 'Domingo' },
];

const DAY_NAMES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

function formatFullDateSpanish(year, month, day) {
  const d = new Date(year, month, day);
  const dayName = DAY_NAMES[d.getDay()];
  const monthName = MONTH_NAMES[month].toLowerCase();
  return `${dayName} ${day} de ${monthName} de ${year}`;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Componente accesible de Calendario Académico 2026 (Norma UNE 153101:2018 y WCAG 2.2 AA).
 * Grilla estructurada lunes a domingo, alto contraste, fecha completa en cifras y panel de lectura fácil.
 */
export const AcademicMonthCalendar = ({
  className = '',
  compact = false,
  onOpenFullCalendar = null,
}) => {
  const { announce, getVoiceProps } = useAccessibility();

  // Fecha de referencia actual (entorno Nexo360 2026)
  const todayRef = useMemo(() => new Date(), []);
  const todayYear = todayRef.getFullYear();
  const todayMonth = todayRef.getMonth();
  const todayDay = todayRef.getDate();
  const todayYmd = `${todayYear}-${pad2(todayMonth + 1)}-${pad2(todayDay)}`;

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth);
  const [selectedYmd, setSelectedYmd] = useState(todayYmd);
  const [academicWeekInfo, setAcademicWeekInfo] = useState(null);
  const [remoteState, setRemoteState] = useState({ events: [], coveredYears: [] });

  // Cargar estado de semana académica y eventos anuales estructurados desde la API
  useEffect(() => {
    let isMounted = true;
    Promise.allSettled([
      api.getCurrentAcademicCalendar(todayYmd),
      api.getAcademicCalendars(),
    ]).then(([currRes, listRes]) => {
      if (!isMounted) return;
      if (currRes.status === 'fulfilled') {
        const info = currRes.value?.current || currRes.value?.academicWeek;
        if (info) setAcademicWeekInfo(info);
      }
      if (listRes.status === 'fulfilled' && Array.isArray(listRes.value?.calendars)) {
        const extracted = extractEventsFromCalendarDocs(listRes.value.calendars);
        if (extracted.events.length > 0) {
          setRemoteState({
            events: extracted.events,
            coveredYears: Array.from(extracted.coveredYears),
          });
        }
      }
    }).catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [todayYmd]);

  const allAcademicEvents = useMemo(
    () =>
      buildVisibleAcademicEvents(
        ACADEMIC_EVENTS,
        remoteState.events,
        remoteState.coveredYears
      ),
    [remoteState]
  );

  // Indexar eventos por fecha YYYY-MM-DD
  const eventsByDate = useMemo(() => {
    const map = new Map();
    allAcademicEvents.forEach((ev) => {
      if (!map.has(ev.date)) {
        map.set(ev.date, []);
      }
      map.get(ev.date).push(ev);
    });
    return map;
  }, [allAcademicEvents]);

  // Próximo evento a partir de la fecha seleccionada
  const nextUpcomingEvent = useMemo(() => {
    return allAcademicEvents.find((ev) => ev.date >= selectedYmd) || allAcademicEvents[0] || null;
  }, [allAcademicEvents, selectedYmd]);

  // Días del mes y alineación lunes a domingo
  const calendarCells = useMemo(() => {
    const firstDayDate = new Date(viewYear, viewMonth, 1);
    // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado
    // Ajustar para que Lunes sea 0 y Domingo sea 6
    const startWeekday = (firstDayDate.getDay() + 6) % 7;
    const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells = [];

    // Celdas del mes anterior para completar la primera fila
    for (let i = startWeekday - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
      const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
      const ymd = `${prevYear}-${pad2(prevMonth + 1)}-${pad2(dayNum)}`;
      cells.push({
        dayNum,
        month: prevMonth,
        year: prevYear,
        ymd,
        isCurrentMonth: false,
        events: eventsByDate.get(ymd) || [],
      });
    }

    // Celdas del mes actual
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      const ymd = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`;
      cells.push({
        dayNum: d,
        month: viewMonth,
        year: viewYear,
        ymd,
        isCurrentMonth: true,
        events: eventsByDate.get(ymd) || [],
      });
    }

    // Celdas del mes siguiente para completar la cuadrícula de 7 columnas
    const totalSlots = cells.length % 7 === 0 ? cells.length : cells.length + (7 - (cells.length % 7));
    const trailingCount = totalSlots - cells.length;
    for (let t = 1; t <= trailingCount; t++) {
      const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
      const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
      const ymd = `${nextYear}-${pad2(nextMonth + 1)}-${pad2(t)}`;
      cells.push({
        dayNum: t,
        month: nextMonth,
        year: nextYear,
        ymd,
        isCurrentMonth: false,
        events: eventsByDate.get(ymd) || [],
      });
    }

    return cells;
  }, [viewYear, viewMonth, eventsByDate]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
      announce(`Mostrando diciembre de ${viewYear - 1}.`);
    } else {
      setViewMonth((m) => m - 1);
      announce(`Mostrando ${MONTH_NAMES[viewMonth - 1].toLowerCase()} de ${viewYear}.`);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
      announce(`Mostrando enero de ${viewYear + 1}.`);
    } else {
      setViewMonth((m) => m + 1);
      announce(`Mostrando ${MONTH_NAMES[viewMonth + 1].toLowerCase()} de ${viewYear}.`);
    }
  };

  const handleGoToday = () => {
    setViewYear(todayYear);
    setViewMonth(todayMonth);
    setSelectedYmd(todayYmd);
    announce(`Calendario centrado en hoy: ${formatFullDateSpanish(todayYear, todayMonth, todayDay)}.`);
  };

  const handleSelectDay = (cell) => {
    setSelectedYmd(cell.ymd);
    const dateText = formatFullDateSpanish(cell.year, cell.month, cell.dayNum);
    const count = cell.events.length;
    if (count > 0) {
      announce(`Fecha seleccionada: ${dateText}. ${count} evento registrado: ${cell.events[0].title}.`);
    } else {
      announce(`Fecha seleccionada: ${dateText}. Sin fechas límite en este día.`);
    }
  };

  // Desglosar fecha seleccionada para el panel de lectura fácil
  const [selYearNum, selMonthNum, selDayNum] = useMemo(() => {
    const parts = selectedYmd.split('-').map(Number);
    return [parts[0], parts[1] - 1, parts[2]];
  }, [selectedYmd]);

  const selectedFullText = useMemo(
    () => formatFullDateSpanish(selYearNum, selMonthNum, selDayNum),
    [selYearNum, selMonthNum, selDayNum]
  );

  const selectedEvents = useMemo(
    () => eventsByDate.get(selectedYmd) || [],
    [eventsByDate, selectedYmd]
  );

  const isSelectedToday = selectedYmd === todayYmd;

  return (
    <div
      className={`${
        compact
          ? 'bg-white rounded-xl p-3'
          : 'bg-white rounded-2xl border border-neutral-200/90 shadow-xs p-4 sm:p-5'
      } flex flex-col justify-between ${className}`}
      aria-labelledby="academic-calendar-card-heading"
    >
      <div>
        {/* Encabezado del componente */}
        <div
          className={`flex items-center justify-between gap-2 border-b border-neutral-100 ${
            compact ? 'pb-2 mb-2' : 'pb-3 mb-3'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-8 h-8 rounded-lg bg-brand-navy/5 text-brand-navy flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <CalendarIcon className="w-4 h-4 text-[#002B49]" />
            </div>
            <div className="min-w-0">
              <h2
                id="academic-calendar-card-heading"
                {...getVoiceProps(`Calendario Académico Duoc UC ${viewYear}`)}
                className={`${
                  compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
                } font-bold text-neutral-900 leading-tight truncate`}
              >
                Calendario Académico {viewYear}
              </h2>
              <p className="text-[11px] text-neutral-600 leading-relaxed truncate">
                {academicWeekInfo?.label
                  ? academicWeekInfo.label
                      .split('•')
                      .map((part) => part.trim())
                      .filter(Boolean)
                      .join(' — ')
                  : 'Sede Alameda — Fechas oficiales'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoToday}
            {...getVoiceProps('Ir a la fecha de hoy en el calendario')}
            className={`${
              compact ? 'min-h-[44px] min-w-[44px] px-3 py-1.5' : 'px-2.5 py-1'
            } text-xs font-bold text-[#002B49] bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49]`}
          >
            Hoy
          </button>
        </div>

        {/* Barra de navegación y grilla de mes */}
        <div className="flex items-center justify-between mb-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Mes anterior"
            {...getVoiceProps('Ver mes anterior')}
            className="min-h-[44px] min-w-[44px] p-1.5 rounded-lg text-neutral-700 hover:text-neutral-900 hover:bg-neutral-100 transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49]"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          <span
            aria-live="polite"
            className="text-xs sm:text-sm font-bold text-neutral-900 leading-tight"
          >
            {MONTH_NAMES[viewMonth]} {viewYear}
          </span>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Mes siguiente"
            {...getVoiceProps('Ver mes siguiente')}
            className="min-h-[44px] min-w-[44px] p-1.5 rounded-lg text-neutral-700 hover:text-neutral-900 hover:bg-neutral-100 transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49]"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Cuadrícula del mes (Lunes a Domingo) */}
        <div
          role="grid"
          aria-label={`Días del mes de ${MONTH_NAMES[viewMonth].toLowerCase()} de ${viewYear}`}
          className="grid grid-cols-7 gap-1 text-center mb-3"
        >
          {/* Encabezados de días */}
          {WEEKDAY_HEADERS.map((wh) => (
            <div
              key={wh.short}
              role="columnheader"
              className="py-1 text-[11px] font-semibold text-neutral-600 normal-case"
            >
              <abbr
                title={wh.full}
                aria-label={wh.full}
                className="no-underline text-neutral-700 font-semibold cursor-help"
              >
                {wh.short}
              </abbr>
            </div>
          ))}

          {/* Días */}
          {calendarCells.map((cell) => {
            const isToday = cell.ymd === todayYmd;
            const isSelected = cell.ymd === selectedYmd;
            const hasEvents = cell.events.length > 0;
            const fullDateLabel = formatFullDateSpanish(cell.year, cell.month, cell.dayNum);
            const eventsLabel = hasEvents
              ? `, ${cell.events.length} evento académico: ${cell.events[0].title}`
              : '';
            const todayLabel = isToday ? ', hoy' : '';
            const selectedLabel = isSelected ? ', seleccionado' : '';

            let buttonClasses =
              'min-w-[32px] min-h-[32px] w-8 h-8 sm:w-8.5 sm:h-8.5 mx-auto flex flex-col items-center justify-center rounded-lg text-xs font-semibold relative transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-1';

            if (!cell.isCurrentMonth) {
              buttonClasses += ' text-neutral-400 opacity-70 hover:opacity-100';
            } else if (isSelected) {
              buttonClasses +=
                ' bg-[#002B49] text-white shadow-xs font-bold ring-2 ring-[#002B49] ring-offset-1';
            } else if (isToday) {
              buttonClasses +=
                ' text-[#002B49] font-black border-2 border-[#002B49] bg-amber-50/70 hover:bg-amber-100';
            } else if (hasEvents) {
              buttonClasses +=
                ' text-neutral-900 bg-amber-50/40 hover:bg-amber-100/60 font-bold border border-amber-300/80';
            } else {
              buttonClasses += ' text-neutral-700 hover:bg-neutral-100';
            }

            return (
              <div key={cell.ymd} role="gridcell" className="flex items-center justify-center p-0.5">
                <button
                  type="button"
                  onClick={() => handleSelectDay(cell)}
                  aria-current={isToday ? 'date' : undefined}
                  aria-pressed={isSelected}
                  aria-label={`${fullDateLabel}${todayLabel}${selectedLabel}${eventsLabel}`}
                  className={buttonClasses}
                >
                  <span className="leading-none">{cell.dayNum}</span>
                  {hasEvents && (
                    <span
                      aria-hidden="true"
                      className={`w-1 h-1 rounded-full absolute bottom-1 ${
                        isSelected ? 'bg-[#FFB81C]' : 'bg-[#002B49]'
                      }`}
                    />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* PANEL DE EVENTOS DEBAJO DEL MES (Lectura Fácil) */}
      <div
        className="mt-2 pt-3 border-t border-neutral-100 text-left"
        aria-live="polite"
        aria-atomic="true"
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <p className="text-xs font-bold text-neutral-900 leading-tight">
            {selectedFullText}
          </p>
          {isSelectedToday && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-[#002B49] border border-amber-300">
              Hoy
            </span>
          )}
        </div>

        {selectedEvents.length > 0 ? (
          <ul className="space-y-1.5 pl-4 list-disc text-xs text-neutral-700 leading-relaxed font-normal">
            {selectedEvents.map((ev) => (
              <li key={`${ev.date}-${ev.title}`} className="marker:text-[#002B49]">
                <span className="font-semibold text-neutral-900">{ev.title}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-neutral-700 leading-relaxed font-normal">
              {isSelectedToday
                ? 'Hoy no hay fechas límite registradas.'
                : 'En este día no hay fechas límite registradas.'}
            </p>

            {nextUpcomingEvent && (
              <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200/80 text-[11px] leading-relaxed">
                <div className="flex items-center gap-1.5 font-bold text-[#002B49] mb-0.5">
                  <CalendarDays className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                  <span>Próximo evento académico {nextUpcomingEvent.date.slice(0, 4)}:</span>
                </div>
                <p className="text-neutral-900 font-semibold">
                  {nextUpcomingEvent.title}
                </p>
                <p className="text-neutral-700 text-[11px] mt-0.5 font-normal">
                  {(() => {
                    const [y, m, d] = nextUpcomingEvent.date.split('-').map(Number);
                    return formatFullDateSpanish(y, m - 1, d);
                  })()}
                </p>
              </div>
            )}
          </div>
        )}


        {typeof onOpenFullCalendar === 'function' && (
          <div className="mt-3 pt-2.5 border-t border-neutral-100">
            <button
              type="button"
              onClick={onOpenFullCalendar}
              {...getVoiceProps('Abrir calendario académico anual completo')}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#EAF2FA] hover:bg-[#002B49] text-[#002B49] hover:text-white border border-[#94B3D1] font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49]"
            >
              <span>Ver calendario académico anual</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AcademicMonthCalendar;
