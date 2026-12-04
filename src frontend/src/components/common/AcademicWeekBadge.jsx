import React, { useEffect, useId, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, X } from 'lucide-react';
import { api } from '@services/api';
import { useAccessibility } from '@context/AccessibilityContext';
import { useOnClickOutside } from '../../hooks/useOnClickOutside';
import { AcademicMonthCalendar } from '../dashboard/AcademicMonthCalendar';

let cachedCalendarPromise = null;
let cachedCalendarData = null;

export function invalidateAcademicWeekCache() {
  cachedCalendarPromise = null;
  cachedCalendarData = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexo360:calendar-updated'));
  }
}

async function fetchAcademicWeekOnce(force = false) {
  if (!force && cachedCalendarData) return cachedCalendarData;
  if (force || !cachedCalendarPromise) {
    cachedCalendarPromise = api
      .getCurrentAcademicCalendar()
      .then((res) => {
        if (res?.success && res.current) {
          cachedCalendarData = res.current;
          return res.current;
        }
        cachedCalendarPromise = null;
        return null;
      })
      .catch(() => {
        cachedCalendarPromise = null;
        return null;
      });
  }
  return cachedCalendarPromise;
}

export const AcademicWeekBadge = ({
  compact = false,
  iconOnlyOnMobile = false,
  className = '',
  interactive = false,
  highlightCalendar = false,
  popoverAlign = 'right',
  onOpenFullCalendar = null,
}) => {
  const { getVoiceProps, announce, reducedMotion } = useAccessibility();
  const [status, setStatus] = useState(() => cachedCalendarData);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const prevHighlightRef = useRef(highlightCalendar);
  const popoverId = useId();

  useEffect(() => {
    let mounted = true;
    fetchAcademicWeekOnce()
      .then((data) => {
        if (mounted && data) setStatus(data);
      })
      .catch(() => {});

    const handleRefresh = () => {
      fetchAcademicWeekOnce(false)
        .then((data) => {
          if (mounted && data) setStatus(data);
        })
        .catch(() => {});
    };

    window.addEventListener('nexo360:calendar-updated', handleRefresh);
    return () => {
      mounted = false;
      window.removeEventListener('nexo360:calendar-updated', handleRefresh);
    };
  }, []);

  // Cierra automáticamente el mini calendario si deja de ser interactivo o al restaurarse el calendario grande
  useEffect(() => {
    if (!interactive && isOpen) {
      setIsOpen(false);
    } else if (prevHighlightRef.current && !highlightCalendar && isOpen) {
      setIsOpen(false);
    }
    prevHighlightRef.current = highlightCalendar;
  }, [interactive, highlightCalendar, isOpen]);

  useOnClickOutside(containerRef, () => setIsOpen(false), {
    enabled: interactive && isOpen,
    ignoreSelector: '#accessibility-panel',
  });

  useEffect(() => {
    if (!interactive || !isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        announce('Mini calendario cerrado', 'polite');
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [interactive, isOpen, announce]);

  if (!status?.label) return null;

  const isWeekZero = Boolean(status.isWeekZero);
  const isExamsOrRecess = status.phase === 'EXAMS' || status.phase === 'RECESS';

  const toneClass =
    interactive && (highlightCalendar || isOpen)
      ? 'bg-[#EAF2FA] text-[#001B2E] border-2 border-[#002B49] shadow-xs'
      : isWeekZero
        ? 'bg-amber-50 text-amber-950 border border-amber-200'
        : isExamsOrRecess
          ? 'bg-indigo-50 text-indigo-950 border border-indigo-200'
          : 'bg-neutral-50 text-neutral-900 border border-neutral-300';

  const secondaryToneClass =
    interactive && (highlightCalendar || isOpen)
      ? 'text-[#002B49]'
      : isWeekZero
        ? 'text-amber-900'
        : isExamsOrRecess
          ? 'text-indigo-700'
          : 'text-neutral-700';

  const iconClass =
    interactive && (highlightCalendar || isOpen)
      ? 'text-[#002B49]'
      : isWeekZero
        ? 'text-amber-700'
        : isExamsOrRecess
          ? 'text-indigo-700'
          : 'text-brand-navy';
  const cleanLabel = (status.label || '')
    .split('•')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
  const titleText = [cleanLabel, status.detail, status.upperYearNote, status.calendarResolution]
    .filter(Boolean)
    .join(' — ');

  const commaIdx = cleanLabel.indexOf(', ');
  const hasLeadingWeek = commaIdx > 0 && cleanLabel.startsWith('Semana ');
  const primaryPart = hasLeadingWeek ? cleanLabel.slice(0, commaIdx) : cleanLabel;
  const secondaryPart = hasLeadingWeek ? cleanLabel.slice(commaIdx) : '';

  const content = (
    <>
      <CalendarDays
        className={`${
          iconOnlyOnMobile ? 'w-5 h-5 md:w-3.5 md:h-3.5' : 'w-3.5 h-3.5'
        } shrink-0 ${iconClass}`}
        aria-hidden="true"
      />
      {hasLeadingWeek ? (
        <span className={iconOnlyOnMobile ? 'hidden md:inline' : undefined}>
          <span className="font-bold whitespace-nowrap">{primaryPart}</span>
          <span className={`font-medium ${secondaryToneClass}`}>{secondaryPart}</span>
        </span>
      ) : (
        <span className={`font-semibold ${iconOnlyOnMobile ? 'hidden md:inline' : ''}`}>
          {status.label}
        </span>
      )}
      {!compact && status.upperYearNote && (
        <span className="hidden 2xl:inline text-xs text-amber-900 font-normal whitespace-nowrap">
          · Cursos sup. Semana 1
        </span>
      )}
    </>
  );

  if (!interactive) {
    return (
      <div
        role="status"
        aria-label={titleText}
        title={titleText}
        {...getVoiceProps(titleText)}
        className={`inline-flex items-center justify-center gap-1.5 rounded-full ${
          iconOnlyOnMobile
            ? 'min-h-[44px] min-w-[44px] px-0 md:px-2.5 md:py-1'
            : 'px-2.5 py-1'
        } text-xs font-medium leading-snug select-none transition-colors whitespace-nowrap shrink-0 ${toneClass} ${className}`}
      >
        {content}
      </div>
    );
  }

  const alignClass = popoverAlign === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0';

  return (
    <div ref={containerRef} className={`relative inline-flex shrink-0 ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          announce(next ? 'Mini calendario académico abierto' : 'Mini calendario académico cerrado', 'polite');
        }}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-controls={popoverId}
        aria-label={`${titleText}. Abrir mini calendario académico`}
        title={titleText}
        {...getVoiceProps(`${cleanLabel}. Haz clic para abrir el mini calendario académico`)}
        className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-full ${
          iconOnlyOnMobile ? 'px-0 md:px-3 md:py-1.5' : 'px-3 py-1.5'
        } text-xs font-medium leading-snug transition-colors duration-200 ease-out motion-reduce:transition-none whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-2 ${toneClass}`}
      >
        {content}
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none ${
            iconOnlyOnMobile ? 'hidden md:inline-block' : ''
          } ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={popoverId}
          role="dialog"
          aria-modal="false"
          aria-label="Mini calendario académico Duoc UC"
          className={`nexo-mini-calendar-popover absolute top-full ${alignClass} mt-2 w-[min(calc(100vw-2rem),360px)] max-h-[calc(100dvh-96px)] overflow-y-auto z-50 rounded-2xl bg-white border-2 border-[#BFD5EA] shadow-[0_20px_48px_-14px_rgba(0,27,46,0.38)] transition-all duration-200 ease-out ${
            reducedMotion ? '!transition-none' : 'motion-reduce:transition-none'
          }`}
        >
          <div className="sticky top-0 z-10 px-3.5 py-2 bg-[#F4F8FC] border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#002B49]">Mini calendario académico</span>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                triggerRef.current?.focus();
              }}
              aria-label="Cerrar mini calendario"
              className="min-h-[44px] min-w-[44px] -my-1 -mr-1.5 rounded-xl text-slate-700 hover:text-[#002B49] hover:bg-slate-200/70 inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <AcademicMonthCalendar
            compact
            onOpenFullCalendar={
              typeof onOpenFullCalendar === 'function'
                ? () => {
                    setIsOpen(false);
                    onOpenFullCalendar();
                  }
                : null
            }
          />
        </div>
      )}
    </div>
  );
};

export default AcademicWeekBadge;
