import React, { useState, useEffect, useMemo } from 'react';
import { CalendarDays, Search, X, Filter, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';
import { useAccessibility } from '../../context/AccessibilityContext';
import DEFAULT_ACADEMIC_CALENDARS from '../../data/academicCalendarsSeed.json';

function hydrateCalendarSections(cal) {
  if (!cal) return null;
  if (Array.isArray(cal.sections) && cal.sections.length > 0) {
    return cal;
  }
  const seedMatch = (Array.isArray(DEFAULT_ACADEMIC_CALENDARS) ? DEFAULT_ACADEMIC_CALENDARS : []).find(
    (s) => Number(s.year) === Number(cal.year)
  );
  if (seedMatch?.sections?.length > 0) {
    return { ...cal, sections: seedMatch.sections };
  }
  return { ...cal, sections: deriveFallbackSections(cal) };
}

const WEEKDAYS_ES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

function formatIsoShort(isoYmd) {
  const m = String(isoYmd || '').trim().match(/^(20\d{2})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const [, yyyy, mm, dd] = m;
  const dt = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd)));
  if (Number.isNaN(dt.getTime())) return null;
  return `${WEEKDAYS_ES[dt.getUTCDay()]} ${dd}-${mm}-${yyyy}`;
}

function buildCellFromRange(start, end, singleDate = false) {
  if (!start) return { start: null, end: null, displayStart: null, displayEnd: null, singleDate: false };
  const isSingle = Boolean(singleDate || !end || end === start);
  return {
    start,
    end: isSingle ? null : end,
    displayStart: formatIsoShort(start),
    displayEnd: isSingle ? null : formatIsoShort(end),
    singleDate: isSingle,
  };
}

function deriveFallbackSections(cal) {
  if (!cal) return [];
  const sem1 = (cal.semesters || []).find((s) => s.semester === 1);
  const sem2 = (cal.semesters || []).find((s) => s.semester === 2);
  const periodoItems = [];
  const examItems = [];
  const regItems = [];

  if (sem1?.weekZeroStart) {
    periodoItems.push({
      description: 'Período Inducción Estudiantes de Inicio (Semana cero)',
      tav: buildCellFromRange(null),
      sem1: buildCellFromRange(sem1.weekZeroStart, sem1.weekZeroEnd),
      sem2: buildCellFromRange(null),
    });
  }
  if (sem1?.prepStart || sem2?.prepStart) {
    periodoItems.push({
      description: 'Período de Preparación y Coordinación Académica',
      tav: buildCellFromRange(null),
      sem1: buildCellFromRange(sem1?.prepStart, sem1?.prepEnd),
      sem2: buildCellFromRange(sem2?.prepStart, sem2?.prepEnd),
    });
  }
  if (sem1?.classesStart || sem2?.classesStart) {
    periodoItems.push({
      description: 'Período de Clases Temporada Académica Ordinaria',
      tav: buildCellFromRange(null),
      sem1: buildCellFromRange(sem1?.classesStart, sem1?.classesEnd),
      sem2: buildCellFromRange(sem2?.classesStart, sem2?.classesEnd),
    });
  }
  if (cal.tav?.start) {
    periodoItems.push({
      description: 'Período de Clases Temporada Académica Extraordinaria de Verano',
      tav: buildCellFromRange(cal.tav.start, cal.tav.end),
      sem1: buildCellFromRange(null),
      sem2: buildCellFromRange(null),
    });
  }
  if (cal.winterRecess?.start) {
    periodoItems.push({
      description: 'Receso de Invierno Institucional',
      tav: buildCellFromRange(null),
      sem1: buildCellFromRange(cal.winterRecess.start, cal.winterRecess.end),
      sem2: buildCellFromRange(null),
    });
  }
  if (cal.tav?.close || sem1?.closeDate || sem2?.closeDate) {
    periodoItems.push({
      description: 'Cierre Académico y Término del Semestre',
      tav: buildCellFromRange(cal.tav?.close, null, true),
      sem1: buildCellFromRange(sem1?.closeDate, null, true),
      sem2: buildCellFromRange(sem2?.closeDate, null, true),
    });
  }
  if (sem1?.surveyStart || sem2?.surveyStart) {
    examItems.push({
      description: 'Encuesta Docente',
      tav: buildCellFromRange(null),
      sem1: buildCellFromRange(sem1?.surveyStart, sem1?.surveyEnd),
      sem2: buildCellFromRange(sem2?.surveyStart, sem2?.surveyEnd),
    });
  }
  if (sem1?.examsStart || sem2?.examsStart) {
    examItems.push({
      description: 'Período de Exámenes',
      tav: buildCellFromRange(null),
      sem1: buildCellFromRange(sem1?.examsStart, sem1?.examsEnd),
      sem2: buildCellFromRange(sem2?.examsStart, sem2?.examsEnd),
    });
  }
  if (sem1?.withdrawalStart || sem2?.withdrawalStart) {
    regItems.push({
      description: 'Período para Retiro de Asignaturas',
      tav: buildCellFromRange(null),
      sem1: buildCellFromRange(sem1?.withdrawalStart, sem1?.withdrawalEnd),
      sem2: buildCellFromRange(sem2?.withdrawalStart, sem2?.withdrawalEnd),
    });
  }
  if (sem1?.riDate || sem2?.riDate) {
    regItems.push({
      description: 'Estado de reprobación por Inasistencia (RI)',
      tav: buildCellFromRange(null),
      sem1: buildCellFromRange(sem1?.riDate, null, true),
      sem2: buildCellFromRange(sem2?.riDate, null, true),
    });
  }

  return [
    { id: 'periodo-academico', title: 'Período Académico', items: periodoItems },
    { id: 'examinaciones', title: 'Examinaciones', items: examItems },
    { id: 'reglamentarios', title: 'Reglamentarios', items: regItems },
  ].filter((sec) => sec.items.length > 0);
}

const PERIOD_OPTIONS = [
  { id: 'all', label: 'Todos los períodos' },
  { id: 'tav', label: 'TAV' },
  { id: 'sem1', label: '1° Semestre' },
  { id: 'sem2', label: '2° Semestre' },
];

const DATE_CHIP_CLASS =
  'nexo-calendar-date-chip inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-[#EAF2FA] text-[#002B49] font-semibold text-xs whitespace-nowrap tabular-nums border border-[#648BB5]';

function renderPeriodCells(cell, periodMode) {
  const startText = cell?.displayStart || (cell?.start ? formatIsoShort(cell.start) : null);
  const endText = cell?.displayEnd || (cell?.end ? formatIsoShort(cell.end) : null);

  if (!startText) {
    if (periodMode === 'all') {
      return (
        <td colSpan={2} className="px-3 py-2.5 text-center border-l border-slate-300/80">
          <span className="text-slate-600 font-medium" aria-label="No aplica">
            —
          </span>
        </td>
      );
    }
    return (
      <>
        <td className="px-3 py-2.5 text-center border-l border-slate-300/80">
          <span className="text-slate-600 font-medium" aria-label="No aplica">
            —
          </span>
        </td>
        <td className="px-3 py-2.5 text-center border-l border-slate-300/80">
          <span className="text-slate-600 font-medium" aria-label="No aplica">
            —
          </span>
        </td>
      </>
    );
  }

  if (cell?.singleDate || !endText) {
    return (
      <td colSpan={2} className="px-3 py-2.5 text-center border-l border-slate-300/80">
        <span className={DATE_CHIP_CLASS}>{startText}</span>
      </td>
    );
  }

  return (
    <>
      <td className="px-3 py-2.5 text-center border-l border-slate-300/80">
        <span className={DATE_CHIP_CLASS}>{startText}</span>
      </td>
      <td className="px-3 py-2.5 text-center border-l border-slate-300/80">
        <span className={DATE_CHIP_CLASS}>{endText}</span>
      </td>
    </>
  );
}

/**
 * Visor anual accesible (WCAG 2.2 AA) del Calendario Académico Duoc UC.
 * Muestra secciones estructuradas año a año con tablas semánticas, contraste >= 4.5:1 y fechas en una sola línea.
 */
export const AcademicCalendarViewer = ({
  calendars: propCalendars = null,
  initialYear = null,
  compact = false,
  hideTitle = false,
}) => {
  const { announce, getVoiceProps } = useAccessibility();
  const initialSeeds = useMemo(
    () =>
      (Array.isArray(DEFAULT_ACADEMIC_CALENDARS) ? DEFAULT_ACADEMIC_CALENDARS : []).map(
        hydrateCalendarSections
      ),
    []
  );
  const [fetchedCalendars, setFetchedCalendars] = useState(initialSeeds);
  const [selectedYear, setSelectedYear] = useState(
    initialYear || initialSeeds[0]?.year || 2026
  );
  const [selectedPeriod, setSelectedPeriod] = useState('all');
  const [selectedSectionId, setSelectedSectionId] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (Array.isArray(propCalendars) && propCalendars.length > 0) {
      return;
    }
    let mounted = true;
    api
      .getAcademicCalendars()
      .then((res) => {
        if (!mounted) return;
        if (res?.success && Array.isArray(res.calendars) && res.calendars.length > 0) {
          const mergedByYear = new Map(initialSeeds.map((c) => [Number(c.year), c]));
          for (const remoteCal of res.calendars) {
            const hydrated = hydrateCalendarSections(remoteCal);
            if (hydrated?.year) {
              mergedByYear.set(Number(hydrated.year), hydrated);
            }
          }
          const sortedList = Array.from(mergedByYear.values()).sort(
            (a, b) => Number(a.year) - Number(b.year)
          );
          setFetchedCalendars(sortedList);
          setSelectedYear((prev) => {
            if (initialYear && sortedList.some((c) => Number(c.year) === Number(initialYear))) {
              return Number(initialYear);
            }
            if (prev && sortedList.some((c) => Number(c.year) === Number(prev))) return prev;
            return res.current?.year || sortedList[0]?.year || 2026;
          });
        }
      })
      .catch(() => {
        // Conserva respaldo canónico local 2026-2027 si no hay conexión con backend
      });
    return () => {
      mounted = false;
    };
  }, [propCalendars, initialYear, initialSeeds]);

  const calendarsList = useMemo(() => {
    const source =
      Array.isArray(propCalendars) && propCalendars.length > 0
        ? propCalendars.map(hydrateCalendarSections).filter(Boolean)
        : fetchedCalendars.length > 0
          ? fetchedCalendars
          : initialSeeds;
    return [...source].sort((a, b) => Number(a.year) - Number(b.year));
  }, [propCalendars, fetchedCalendars, initialSeeds]);

  useEffect(() => {
    if (calendarsList.length === 0) return;
    setSelectedYear((prev) => {
      if (initialYear && calendarsList.some((c) => Number(c.year) === Number(initialYear))) {
        return Number(initialYear);
      }
      if (prev && calendarsList.some((c) => Number(c.year) === Number(prev))) return prev;
      return calendarsList[0].year;
    });
  }, [calendarsList, initialYear]);

  const activeCalendar = useMemo(() => {
    const pool = calendarsList.length > 0 ? calendarsList : initialSeeds;
    return pool.find((c) => Number(c.year) === Number(selectedYear)) || pool[0];
  }, [calendarsList, initialSeeds, selectedYear]);

  const resolvedSections = useMemo(() => {
    if (!activeCalendar) return [];
    if (Array.isArray(activeCalendar.sections) && activeCalendar.sections.length > 0) {
      return activeCalendar.sections;
    }
    return deriveFallbackSections(activeCalendar);
  }, [activeCalendar]);

  useEffect(() => {
    if (selectedSectionId !== 'all' && !resolvedSections.some((s) => s.id === selectedSectionId)) {
      setSelectedSectionId('all');
    }
  }, [resolvedSections, selectedSectionId]);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resolvedSections
      .filter((sec) => selectedSectionId === 'all' || sec.id === selectedSectionId)
      .map((sec) => {
        const items = (sec.items || []).filter((item) => {
          const matchesPeriod =
            selectedPeriod === 'all' ? true : Boolean(item?.[selectedPeriod]?.start);
          if (!matchesPeriod) return false;
          if (!q) return true;
          const haystack = [
            sec.title,
            item.description,
            item.tav?.displayStart,
            item.tav?.displayEnd,
            item.sem1?.displayStart,
            item.sem1?.displayEnd,
            item.sem2?.displayStart,
            item.sem2?.displayEnd,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        });
        return { ...sec, items };
      })
      .filter((sec) => sec.items.length > 0);
  }, [resolvedSections, selectedSectionId, selectedPeriod, searchQuery]);

  const totalVisibleItems = useMemo(
    () => filteredSections.reduce((acc, s) => acc + s.items.length, 0),
    [filteredSections]
  );

  const yearSelectorControls = calendarsList.length > 0 && (
    <div role="group" aria-label="Seleccionar año académico" className="flex flex-wrap items-center gap-2">
      {calendarsList.map((cal) => {
        const isActive = Number(cal.year) === Number(activeCalendar.year);
        return (
          <button
            key={cal.year}
            type="button"
            onClick={() => {
              setSelectedYear(cal.year);
              announce(`Mostrando calendario académico ${cal.year}`, 'polite');
            }}
            aria-pressed={isActive}
            {...getVoiceProps(`Ver calendario año ${cal.year}`)}
            className={`min-h-[44px] min-w-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-2 ${
              isActive
                ? 'bg-[#002B49] text-white border-[#002B49] shadow-xs'
                : 'bg-white text-slate-900 border-slate-400 hover:bg-slate-100 hover:border-[#002B49]'
            }`}
          >
            Año {cal.year}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={hideTitle ? '' : compact ? 'space-y-4' : 'space-y-5'}>
      {!hideTitle && (
        /* Cabecera del visor: selector anual + resolución (modo independiente/admin) */
        <div className="p-4 sm:p-5 rounded-2xl bg-[#F4F8FC] border-2 border-slate-300 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-[#002B49]">
              <CalendarDays className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h4
                {...getVoiceProps(`Calendario Académico ${activeCalendar.year}`)}
                className="text-base sm:text-lg font-bold text-slate-900"
              >
                Calendario Académico {activeCalendar.year}
              </h4>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>{activeCalendar.resolution || `Calendario Académico Oficial Duoc UC ${activeCalendar.year}`}</span>
            </p>
          </div>

          {yearSelectorControls}
        </div>
      )}

      {/* Barra unificada de año (si hideTitle), período, búsqueda y sección */}
      <div
        className={
          hideTitle
            ? 'bg-slate-50/80 border-b border-slate-200 px-4 py-4 sm:px-8 space-y-3.5'
            : 'p-4 rounded-2xl bg-white border border-slate-300 space-y-3.5'
        }
      >
        {hideTitle && (
          <div className="pb-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed flex items-center gap-1.5 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span className="font-medium">
                {activeCalendar.resolution || `Calendario Académico Oficial Duoc UC ${activeCalendar.year}`}
              </span>
            </p>
            {yearSelectorControls}
          </div>
        )}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div role="group" aria-label="Filtrar por período académico" className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 mr-1">
              <Filter className="w-3.5 h-3.5 text-[#002B49]" aria-hidden="true" />
              <span>Período:</span>
            </span>
            {PERIOD_OPTIONS.map((opt) => {
              const isSelected = selectedPeriod === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedPeriod(opt.id)}
                  aria-pressed={isSelected}
                  className={`min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-1 ${
                    isSelected
                      ? 'bg-[#002B49] text-white border-[#002B49]'
                      : 'bg-slate-50 text-slate-900 border-slate-400 hover:bg-[#EAF2FA] hover:border-[#002B49]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="relative flex-1 md:max-w-xs flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar hito o fecha..."
                aria-label="Buscar hito o fecha en el calendario académico"
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-600 bg-white border border-slate-400 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49]"
              />
            </div>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda de calendario"
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-400 bg-slate-50 hover:bg-slate-100 text-slate-900 inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {resolvedSections.length > 1 && (
          <div role="group" aria-label="Filtrar por sección del calendario" className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setSelectedSectionId('all')}
              aria-pressed={selectedSectionId === 'all'}
              className={`min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] ${
                selectedSectionId === 'all'
                  ? 'bg-[#EAF2FA] text-[#002B49] border-2 border-[#002B49] font-bold'
                  : 'bg-white text-slate-800 border-slate-400 hover:bg-slate-50'
              }`}
            >
              Todas las secciones ({resolvedSections.length})
            </button>
            {resolvedSections.map((sec) => {
              const isSelected = selectedSectionId === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setSelectedSectionId(sec.id)}
                  aria-pressed={isSelected}
                  className={`min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] ${
                    isSelected
                      ? 'bg-[#EAF2FA] text-[#002B49] border-2 border-[#002B49] font-bold'
                      : 'bg-white text-slate-800 border-slate-400 hover:bg-slate-50'
                  }`}
                >
                  {sec.title} ({sec.items.length})
                </button>
              );
            })}
          </div>
        )}

        <p aria-live="polite" className="text-xs text-slate-700 font-medium">
          Mostrando {totalVisibleItems} {totalVisibleItems === 1 ? 'hito registrado' : 'hitos registrados'} en {filteredSections.length}{' '}
          {filteredSections.length === 1 ? 'sección' : 'secciones'} ({activeCalendar.year}).
        </p>
      </div>

      {/* Tablas semánticas por sección */}
      <div className={hideTitle ? 'px-4 py-5 sm:px-8 sm:py-6 space-y-5' : ''}>
        {filteredSections.length === 0 ? (
          <div className="p-6 rounded-2xl border border-slate-300 bg-slate-50 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">
              No se encontraron fechas que coincidan con tu filtro.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedPeriod('all');
                setSelectedSectionId('all');
                setSearchQuery('');
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#002B49] text-white text-xs font-semibold hover:bg-[#001D33] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-2"
            >
              Restablecer filtros
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredSections.map((sec) => {
              const headingId = `cal-sec-${activeCalendar.year}-${sec.id}`;
              return (
                <section
                  key={sec.id}
                  aria-labelledby={headingId}
                  className="rounded-2xl border border-slate-300 bg-white overflow-hidden shadow-2xs"
                >
                  <div className="px-4 py-3 bg-[#F4F8FC] border-b border-slate-300 border-l-4 border-l-[#002B49]">
                    <h5 id={headingId} className="text-sm sm:text-base font-bold text-[#002B49]">
                      {sec.title}
                    </h5>
                  </div>

                  <div className="overflow-x-auto nexo-modal-scroll">
                    <table className="nexo-calendar-table w-full border-collapse text-left text-xs sm:text-sm">
                      <caption className="sr-only">
                        {sec.title} del Calendario Académico {activeCalendar.year}
                      </caption>
                      {selectedPeriod === 'all' ? (
                        <thead>
                          <tr className="bg-[#002B49] text-white">
                            <th
                              rowSpan={2}
                              scope="col"
                              className="px-4 py-2.5 font-bold text-xs uppercase tracking-wide min-w-[240px]"
                            >
                              Descripción
                            </th>
                            <th
                              colSpan={2}
                              scope="colgroup"
                              className="px-3 py-2 text-center font-bold text-xs uppercase tracking-wide border-l border-white/25"
                            >
                              TAV (Verano)
                            </th>
                            <th
                              colSpan={2}
                              scope="colgroup"
                              className="px-3 py-2 text-center font-bold text-xs uppercase tracking-wide border-l border-white/25"
                            >
                              1° Semestre
                            </th>
                            <th
                              colSpan={2}
                              scope="colgroup"
                              className="px-3 py-2 text-center font-bold text-xs uppercase tracking-wide border-l border-white/25"
                            >
                              2° Semestre
                            </th>
                          </tr>
                          <tr className="bg-[#0B3B5E] text-slate-100">
                            <th scope="col" className="px-3 py-1.5 text-center text-xs font-semibold border-l border-t border-white/20 whitespace-nowrap">
                              Inicio
                            </th>
                            <th scope="col" className="px-3 py-1.5 text-center text-xs font-semibold border-l border-t border-white/20 whitespace-nowrap">
                              Término
                            </th>
                            <th scope="col" className="px-3 py-1.5 text-center text-xs font-semibold border-l border-t border-white/20 whitespace-nowrap">
                              Inicio
                            </th>
                            <th scope="col" className="px-3 py-1.5 text-center text-xs font-semibold border-l border-t border-white/20 whitespace-nowrap">
                              Término
                            </th>
                            <th scope="col" className="px-3 py-1.5 text-center text-xs font-semibold border-l border-t border-white/20 whitespace-nowrap">
                              Inicio
                            </th>
                            <th scope="col" className="px-3 py-1.5 text-center text-xs font-semibold border-l border-t border-white/20 whitespace-nowrap">
                              Término
                            </th>
                          </tr>
                        </thead>
                      ) : (
                        <thead>
                          <tr className="bg-[#002B49] text-white">
                            <th scope="col" className="px-4 py-2.5 font-bold text-xs uppercase tracking-wide min-w-[260px]">
                              Descripción
                            </th>
                            <th scope="col" className="px-3 py-2.5 text-center font-bold text-xs uppercase tracking-wide border-l border-white/25 whitespace-nowrap">
                              Inicio ({PERIOD_OPTIONS.find((p) => p.id === selectedPeriod)?.label})
                            </th>
                            <th scope="col" className="px-3 py-2.5 text-center font-bold text-xs uppercase tracking-wide border-l border-white/25 whitespace-nowrap">
                              Término ({PERIOD_OPTIONS.find((p) => p.id === selectedPeriod)?.label})
                            </th>
                          </tr>
                        </thead>
                      )}
                      <tbody className="divide-y divide-slate-300">
                        {sec.items.map((item) => (
                          <tr key={`${sec.id}-${item.description}`} className="hover:bg-slate-50/90 transition-colors">
                            <th
                              scope="row"
                              className="px-4 py-2.5 font-semibold text-slate-900 align-middle leading-snug"
                            >
                              {item.description}
                            </th>
                            {selectedPeriod === 'all' ? (
                              <>
                                {renderPeriodCells(item.tav, 'all')}
                                {renderPeriodCells(item.sem1, 'all')}
                                {renderPeriodCells(item.sem2, 'all')}
                              </>
                            ) : (
                              renderPeriodCells(item[selectedPeriod], selectedPeriod)
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default AcademicCalendarViewer;
