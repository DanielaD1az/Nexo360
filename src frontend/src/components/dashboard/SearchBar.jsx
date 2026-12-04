import React, { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';

export const QUICK_FILTERS = [
  { label: 'Inclusión y apoyos', query: 'apoyos' },
  { label: 'Justificar inasistencia', query: 'inasistencia' },
  { label: 'Certificado de notas', query: 'certificado de notas' },
  { label: 'Toma de ramos', query: 'inscripción de asignaturas' },
  { label: 'Estudiante cuidador', query: 'cuidador' },
  { label: 'Gratuidad y CAE', query: 'gratuidad' },
  { label: 'Revalidar o perder TNE', query: 'TNE' },
  { label: 'Clave, MFA, AVA y WiFi', query: 'MFA' },
  { label: 'Contrato de continuidad', query: 'contrato de continuidad' },
];

/**
 * Dock reutilizable de sugerencias rápidas ("Temas frecuentes").
 * Puede mostrarse inline bajo el buscador o reubicarse en la columna derecha del Hero durante una búsqueda.
 */
export const QuickTopicsDock = ({
  searchTerm = '',
  onSelectTopic,
  className = 'mt-4',
}) => {
  const { announce, getVoiceProps } = useAccessibility();

  const handleChipClick = (chip) => {
    const isSame = searchTerm.toLowerCase() === chip.query.toLowerCase();
    const nextValue = isSame ? '' : chip.query;
    onSelectTopic(nextValue);
    if (nextValue) {
      announce(`Buscando: ${chip.label}.`);
    } else {
      announce('Filtro desactivado. Mostrando todo el contenido.');
    }
  };

  return (
    <div className={`nexo-dock flex flex-wrap items-center gap-2 ${className}`}>
      <span
        {...getVoiceProps('Temas frecuentes')}
        className="text-xs font-semibold text-slate-100 mr-1.5"
      >
        Temas frecuentes:
      </span>
      {QUICK_FILTERS.map((chip) => {
        const isActive = searchTerm.toLowerCase() === chip.query.toLowerCase();
        return (
          <button
            key={chip.label}
            type="button"
            onClick={() => handleChipClick(chip)}
            aria-pressed={isActive}
            {...getVoiceProps(
              `Tema frecuente: ${chip.label}${isActive ? ', filtro activo' : ''}`
            )}
            className={`nexo-dock-item min-h-[44px] px-3 py-2 text-xs font-semibold rounded-lg border transition-all duration-200 ease-out motion-reduce:transition-none active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB800] ${
              isActive
                ? 'bg-[#FFB800] text-[#001B2E] border-[#FFB800] font-bold shadow-xs'
                : 'bg-white/12 text-white border-white/25 hover:bg-[#FFB800] hover:text-[#001B2E] hover:border-[#FFB800]'
            }`}
          >
            {chip.label}
          </button>
        );
      })}
    </div>
  );
};

/**
 * Buscador Principal del Centro de Ayuda (Duoc UC - Sede Alameda)
 * Patrón Spotlight / Command inspirado en Beam Search (21st.dev).
 */
export const SearchBar = ({
  searchTerm,
  onSearchChange,
  resultsCount,
  matchedSectionsCount = 0,
  matchedArticlesCount = 0,
  showQuickTopics = true,
  activeFilterLabel = '',
  onClearAll = null,
}) => {
  const { announce, getVoiceProps } = useAccessibility();
  const inputRef = useRef(null);

  useEffect(() => {
    const handleGlobalKeyDown = (event) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const active = document.activeElement;
      const tag = active?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        active?.isContentEditable
      ) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const handleClear = () => {
    if (typeof onClearAll === 'function') {
      onClearAll();
    } else {
      onSearchChange('');
    }
    announce('Búsqueda limpiada. Mostrando todas las categorías.');
    inputRef.current?.focus();
  };

  const hasQueryText = searchTerm.trim().length > 0;
  const showStatusBar = hasQueryText || Boolean(activeFilterLabel);

  return (
    <search
      role="search"
      aria-label="Buscar trámites, beneficios o respuestas en el Centro de Ayuda Duoc UC - Sede Alameda"
      className="w-full"
    >
      <label htmlFor="dashboard-search" className="sr-only">
        Buscar trámites, dudas o servicios estudiantiles en Duoc UC Sede Alameda
      </label>

      {/* Campo de búsqueda principal estilo Spotlight / Command sobre Hero oscuro */}
      <div className="nexo-spotlight-beam relative flex items-center group rounded-2xl bg-white text-slate-900 border border-white/20 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.2)] focus-within:ring-2 focus-within:ring-[#FFB800] focus-within:border-[#FFB800] overflow-hidden transition-all duration-200 ease-out motion-reduce:transition-none">
        <div
          className="pl-4 sm:pl-5 pointer-events-none text-[#002B49] group-focus-within:text-[#001B2E] transition-colors flex items-center shrink-0"
          aria-hidden="true"
        >
          <Search className="w-5 h-5" />
        </div>

        <input
          ref={inputRef}
          id="dashboard-search"
          type="text"
          role="searchbox"
          autoComplete="off"
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && showStatusBar) {
              e.preventDefault();
              handleClear();
            }
          }}
          placeholder="Busca un trámite, certificado o ayuda..."
          {...getVoiceProps(
            `Buscador de trámites Sede Alameda${searchTerm ? `, texto actual: ${searchTerm}` : ', escribe para buscar'}`
          )}
          className="nexo-search-input w-full min-h-[54px] sm:min-h-[60px] px-3 sm:px-4 py-3.5 sm:py-4 border-0 outline-none ring-0 bg-transparent text-slate-900 text-sm sm:text-base lg:text-lg font-medium placeholder:text-xs sm:placeholder:text-base placeholder:text-slate-600 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden [&::-ms-clear]:hidden [&::-ms-reveal]:hidden"
        />

        {hasQueryText ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Limpiar búsqueda"
            {...getVoiceProps('Limpiar búsqueda')}
            className="mr-1.5 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-700 hover:text-[#001B2E] hover:bg-slate-100 rounded-xl transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            title="Presiona / para buscar"
            className="hidden sm:inline-flex items-center px-2 py-1 mr-3.5 font-mono text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200/90 rounded-lg shrink-0 select-none"
          >
            /
          </kbd>
        )}
      </div>

      {/* Sugerencias rápidas inline (se reubican a la columna derecha durante la búsqueda) */}
      {showQuickTopics && (
        <QuickTopicsDock searchTerm={searchTerm} onSelectTopic={onSearchChange} />
      )}

      {/* Barra de conteo de resultados y limpieza */}
      {showStatusBar && (
        <div
          className="mt-3 px-4 py-2 bg-white/12 border border-white/25 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-slate-100 transition-all duration-200 ease-out motion-reduce:transition-none"
          aria-live="polite"
        >
          {hasQueryText ? (
            <span
              {...getVoiceProps(
                `Mostrando ${matchedSectionsCount} trámites, ${matchedArticlesCount} guías y ${resultsCount} categorías para ${searchTerm}`
              )}
            >
              Mostrando <strong className="font-mono text-[#FFB800]">{matchedSectionsCount}</strong>{' '}
              {matchedSectionsCount === 1 ? 'trámite' : 'trámites'},{' '}
              <strong className="font-mono text-[#FFB800]">{matchedArticlesCount}</strong>{' '}
              {matchedArticlesCount === 1 ? 'guía' : 'guías'} y{' '}
              <strong className="font-mono text-[#FFB800]">{resultsCount}</strong>{' '}
              {resultsCount === 1 ? 'categoría' : 'categorías'} para{' '}
              <strong className="text-white">&ldquo;{searchTerm}&rdquo;</strong>
            </span>
          ) : (
            <span
              {...getVoiceProps(
                `Filtro activo ${activeFilterLabel}. Mostrando ${resultsCount} categorías.`
              )}
            >
              Mostrando <strong className="font-mono text-[#FFB800]">{resultsCount}</strong>{' '}
              {resultsCount === 1 ? 'categoría' : 'categorías'} en{' '}
              <strong className="text-white">{activeFilterLabel}</strong>
            </span>
          )}
          <button
            type="button"
            onClick={handleClear}
            {...getVoiceProps('Limpiar filtro de búsqueda')}
            className="min-h-[44px] px-3 py-1.5 text-[#FFB800] hover:bg-white/10 hover:underline font-semibold rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB800] inline-flex items-center"
          >
            Limpiar filtro
          </button>
        </div>
      )}
    </search>
  );
};
