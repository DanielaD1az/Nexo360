import React from 'react';
import {
  GraduationCap,
  Compass,
  BookOpen,
  HeartHandshake,
  CreditCard,
  Laptop,
  Award,
  ShieldAlert,
  Users,
  ChevronRight,
} from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';
import { simplifyText } from '../../utils/clearReadingUtils';

const ICON_MAP = {
  GraduationCap,
  Compass,
  BookOpen,
  HeartHandshake,
  CreditCard,
  Laptop,
  Award,
  ShieldAlert,
  Users,
};

/**
 * Tarjeta de Categoría del Centro de Ayuda (Duoc UC - Sede Alameda)
 * Diseño limpio, estructurado como lista editorial de temas para evitar sobrecarga sensorial.
 */
export const ModuleCard = ({
  category,
  onSelect,
  onSelectSubmodule,
  isTransitionSource = false,
}) => {
  const { getVoiceProps, clearReadingMode, reducedMotion } = useAccessibility();
  const IconComponent = ICON_MAP[category.iconName] || BookOpen;
  const previewSubmodules = category.submodules.slice(0, 4);
  const remainingCount = Math.max(0, category.submodules.length - previewSubmodules.length);
  const displayDescription = clearReadingMode
    ? simplifyText(category.description, { maxSentences: 1, maxChars: 130 })
    : category.description;
  const cardVoiceProps = getVoiceProps(
    `${category.title}. ${displayDescription} Incluye ${category.submodules.length} trámites.`
  );

  return (
    <article
      aria-labelledby={`cat-heading-${category.id}`}
      {...cardVoiceProps}
      onFocus={(event) => {
        if (event.target === event.currentTarget) {
          cardVoiceProps.onFocus(event);
        }
      }}
      className="group relative w-full h-full min-w-0 flex flex-col justify-between rounded-2xl bg-[#F4F8FC] hover:bg-white p-5 sm:p-6 text-left border border-[#D5E2EE] border-t-2 border-t-transparent hover:border-[#BFD3E6] hover:border-t-[#FFB800] focus-within:border-t-[#FFB800] hover:shadow-[0_14px_32px_-14px_rgba(0,43,73,0.14)] transition-all duration-200 motion-reduce:transition-none overflow-hidden"
    >
      <div className="w-full">
        {/* Cabecera limpia: Ícono institucional azul marino y contador monospace */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <div
            className="nexo-category-icon w-10 h-10 rounded-xl bg-[#002B49] text-[#FFB800] group-hover:bg-[#001B2E] flex items-center justify-center shrink-0 transition-colors duration-200 motion-reduce:transition-none shadow-xs"
            aria-hidden="true"
          >
            <IconComponent className="w-5 h-5" aria-hidden="true" />
          </div>

          <span className="font-mono text-[11px] font-semibold text-slate-600 bg-white px-2.5 py-1 rounded-md border border-[#D5E2EE]">
            {category.submodules.length} trámites
          </span>
        </div>

        {/* Título de categoría */}
        <h3
          id={`cat-heading-${category.id}`}
          style={!reducedMotion && isTransitionSource ? { viewTransitionName: 'nexo-guide-title' } : undefined}
          className="text-base sm:text-lg font-bold text-[#001B2E] tracking-tight mb-1.5 leading-snug"
        >
          <button
            type="button"
            onClick={() => onSelect(category)}
            {...getVoiceProps(`Abrir categoría ${category.title}`)}
            className="text-left hover:text-[#002B49] transition-colors duration-180 motion-reduce:transition-none rounded-md cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800]"
          >
            {category.title}
          </button>
        </h3>

        {/* Descripción breve y humana */}
        <p className="text-slate-600 text-xs sm:text-sm leading-relaxed mb-4 font-normal">
          {displayDescription}
        </p>

        {/* Lista limpia de apartados directos con espaciado generoso */}
        <div className="mb-4 border-t border-[#D5E2EE] pt-2">
          <ul className="divide-y divide-[#E2ECF5]" aria-label={`Apartados frecuentes de ${category.title}`}>
            {previewSubmodules.map((sub) => (
              <li key={sub.id}>
                <button
                  type="button"
                  onClick={() =>
                    onSelectSubmodule ? onSelectSubmodule(category, sub) : onSelect(category)
                  }
                  aria-label={`Ver ${sub.title} en ${category.title}`}
                  {...getVoiceProps(`${sub.title}, en ${category.title}`)}
                  className="w-full min-h-[44px] py-2.5 px-2.5 -mx-1 rounded-lg text-left text-xs sm:text-sm font-semibold text-slate-700 hover:text-[#001B2E] hover:bg-[#EAF2FA] flex items-center justify-between gap-2 transition-colors duration-180 motion-reduce:transition-none group/row cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800]"
                >
                  <span className="truncate">{sub.title}</span>
                  <ChevronRight
                    className="w-4 h-4 text-slate-400 group-hover/row:text-[#001B2E] group-hover/row:translate-x-0.5 transition-all duration-180 motion-reduce:transition-none shrink-0"
                    aria-hidden="true"
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Pie de tarjeta con botón de alto contraste */}
      <div className="w-full mt-auto pt-4 border-t border-slate-200/70 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelect(category)}
          aria-haspopup="dialog"
          aria-label={`Ver todos los apartados de ${category.title}`}
          {...getVoiceProps(
            remainingCount > 0
              ? `Ver todos los ${category.submodules.length} trámites de ${category.title}`
              : `Explorar categoría ${category.title}`
          )}
          className="min-h-[44px] flex-1 bg-[#001B2E] hover:bg-[#002B49] text-white px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 border border-[#001B2E] hover:shadow-md transition-all duration-200 motion-reduce:transition-none active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800]"
        >
          <span>
            {remainingCount > 0
              ? `Ver todos (${category.submodules.length})`
              : 'Explorar categoría'}
          </span>
        </button>
      </div>
    </article>
  );
};
