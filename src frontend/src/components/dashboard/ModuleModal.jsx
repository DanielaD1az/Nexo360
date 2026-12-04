import React, { useEffect, useRef, useState, useCallback, Suspense } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ArrowLeft,
  BookOpen,
  CheckCircle,
  Package,
  FileText,
  Info,
  ChevronRight,
  Video,
} from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import { useOnClickOutside } from '../../hooks/useOnClickOutside';
import { lazyLoad } from '../../utils/lazyLoad';
import { simplifyText, simplifyArticleHtml } from '../../utils/clearReadingUtils';
import { sanitizeArticleHtml, escapeHtml } from '../../utils/sanitizeHtml';
import { AcademicCalendarViewer } from '../common/AcademicCalendarViewer';
import { YouTubeTutorialPlayer } from '../common/YouTubeTutorialPlayer';

const TomaRamosSimulator = lazyLoad(
  () => import('../simulation/TomaRamosSimulator'),
  'TomaRamosSimulator'
);

const YOUTUBE_URL_RE =
  /(?:https?:)?\/\/(?:www\.)?(?:youtube(?:-nocookie)?\.com\/(?:embed\/|shorts\/|watch\?(?:[^"'\s<]*&)?v=)|youtu\.be\/)([A-Za-z0-9_-]{11})/gi;

const YOUTUBE_IFRAME_RE =
  /<iframe\b[^>]*src\s*=\s*["'][^"']*youtube(?:-nocookie)?\.com\/[^"']*["'][^>]*>(?:[\s\S]*?<\/iframe>)?/gi;

function extractYouTubeVideos(html) {
  if (typeof html !== 'string' || !html) return [];
  const seen = new Set();
  const videos = [];
  YOUTUBE_URL_RE.lastIndex = 0;
  let match = YOUTUBE_URL_RE.exec(html);
  while (match) {
    const id = match[1];
    if (id && !seen.has(id)) {
      seen.add(id);
      videos.push({
        id,
        embedUrl: `https://www.youtube.com/embed/${id}`,
        watchUrl: `https://www.youtube.com/watch?v=${id}`,
      });
    }
    match = YOUTUBE_URL_RE.exec(html);
  }
  return videos;
}

function stripYouTubeIframes(html) {
  if (typeof html !== 'string' || !html) return '';
  return html.replace(YOUTUBE_IFRAME_RE, '');
}

function normalizeEmbeddedYouTubeHtml(html) {
  return sanitizeArticleHtml(html);
}

function formatInlineRequirements(requirements) {
  if (!Array.isArray(requirements) || requirements.length === 0) return '';
  const cleaned = requirements
    .map((req) => {
      let text = String(req || '').trim();
      while (text.endsWith('.') || text.endsWith(';')) {
        text = text.slice(0, -1);
      }
      return text;
    })
    .filter(Boolean);
  if (cleaned.length === 0) return '';
  if (cleaned.length === 1) return cleaned[0];
  return `${cleaned.slice(0, -1).join(', ')} y ${cleaned[cleaned.length - 1]}`;
}

function resolveModalHeader(category, activeTramite, activeArticle, clearReadingMode) {
  let headerData;
  if (activeArticle) {
    headerData = {
      eyebrow: `${category.title} — ${activeTramite?.title || 'Guía'}`,
      title: activeArticle.title,
      description: 'Guía oficial del Centro de Ayuda Duoc UC - Sede Alameda para consulta inmediata.',
    };
  } else if (activeTramite) {
    const baseDesc = String(activeTramite.description || '').trim();
    const inlineReqs = formatInlineRequirements(activeTramite.requirements);
    let combinedDesc = baseDesc;
    if (inlineReqs && !baseDesc.toLowerCase().includes(inlineReqs.toLowerCase())) {
      const normalizedBase = baseDesc ? `${baseDesc.replace(/[.]$/, '')}. ` : '';
      combinedDesc = `${normalizedBase}Requiere: ${inlineReqs}.`;
    }
    headerData = {
      eyebrow: category.title,
      title: activeTramite.title,
      description: combinedDesc,
    };
  } else {
    headerData = {
      eyebrow: 'Categoría de ayuda — Sede Alameda',
      title: category.title,
      description: category.description,
    };
  }

  if (!clearReadingMode) {
    return headerData;
  }

  return {
    ...headerData,
    description: simplifyText(headerData.description, { maxSentences: 1, maxChars: 135 }),
  };
}

export const ModuleModal = ({
  category,
  initialSubmodule = null,
  initialArticle = null,
  hasSharedTitleTransition = false,
  onOpenSimulator = null,
  onClose,
}) => {
  const { announce, getVoiceProps, clearReadingMode, reducedMotion } = useAccessibility();
  const modalRef = useRef(null);
  const closeButtonRef = useRef(null);
  const articleBackButtonRef = useRef(null);
  const calendarScrollRef = useRef(null);
  const articleTriggerRefs = useRef(new Map());
  const lastOpenedArticleKeyRef = useRef(null);
  const shouldRestoreArticleFocusRef = useRef(false);

  const [activeTramite, setActiveTramite] = useState(initialSubmodule);
  const [activeArticle, setActiveArticle] = useState(initialArticle);
  const [showSimulator, setShowSimulator] = useState(false);
  const [showFullArticleText, setShowFullArticleText] = useState(false);

  useEffect(() => {
    setActiveTramite(initialSubmodule || null);
    setActiveArticle(initialArticle || null);
    setShowFullArticleText(false);
    lastOpenedArticleKeyRef.current = null;
    shouldRestoreArticleFocusRef.current = false;
  }, [initialSubmodule, initialArticle, category]);

  useEffect(() => {
    if (!category) return;
    const targetTitle =
      initialArticle?.title || initialSubmodule?.title || category.title;
    announce(
      `Abriendo información de ${targetTitle}. Presiona Escape para regresar o cerrar.`,
      'polite'
    );
  }, [category, initialSubmodule, initialArticle, announce]);

  useEffect(() => {
    if (activeArticle) {
      calendarScrollRef.current?.scrollTo?.({ top: 0 });
      const frame = requestAnimationFrame(() => {
        articleBackButtonRef.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    }
    if (!activeArticle && activeTramite && shouldRestoreArticleFocusRef.current) {
      shouldRestoreArticleFocusRef.current = false;
      const key = lastOpenedArticleKeyRef.current;
      if (key) {
        const frame = requestAnimationFrame(() => {
          articleTriggerRefs.current.get(key)?.focus();
        });
        return () => cancelAnimationFrame(frame);
      }
    }
    return undefined;
  }, [activeArticle, activeTramite]);

  const handleCloseArticle = useCallback(() => {
    shouldRestoreArticleFocusRef.current = true;
    setActiveArticle(null);
    announce(
      `Regresando a ${activeTramite ? activeTramite.title : 'los artículos del tema'}`,
      'polite'
    );
  }, [activeTramite, announce]);

  const handleModalEscape = useCallback(() => {
    if (showSimulator) {
      setShowSimulator(false);
      announce('Cerrando simulador y regresando al trámite', 'polite');
    } else if (activeArticle) {
      handleCloseArticle();
    } else if (activeTramite) {
      setActiveTramite(null);
      announce('Regresando a la lista de temas', 'polite');
    } else {
      onClose();
      announce('Ventana cerrada', 'polite');
    }
  }, [showSimulator, activeArticle, activeTramite, handleCloseArticle, onClose, announce]);

  useAccessibleModal({
    isOpen: Boolean(category),
    onClose: handleModalEscape,
    containerRef: modalRef,
    initialFocusRef: closeButtonRef,
  });

  useOnClickOutside(modalRef, onClose, {
    enabled: Boolean(category),
    ignoreSelector: '#accessibility-panel',
  });

  if (!category) return null;

  const { eyebrow, title, description } = resolveModalHeader(
    category,
    activeTramite,
    activeArticle,
    clearReadingMode
  );

  const handleSelectTramite = (sub) => {
    lastOpenedArticleKeyRef.current = null;
    shouldRestoreArticleFocusRef.current = false;
    setActiveTramite(sub);
    setActiveArticle(null);
    setShowFullArticleText(false);
    announce(`Mostrando pasos para ${sub.title}`);
  };

  const handleOpenArticle = (art) => {
    lastOpenedArticleKeyRef.current = art.id || art.title;
    shouldRestoreArticleFocusRef.current = false;
    setActiveArticle(art);
    setShowFullArticleText(false);
    announce(`Abriendo guía completa: ${art.title}`, 'polite');
  };

  const isAcademicCalendarArticle = Boolean(
    activeArticle &&
      (String(activeArticle.id) === '33719813119245' ||
        String(activeTramite?.id || '').startsWith('calendario-academico') ||
        /calendario\s+acad[eé]mico/i.test(String(activeArticle.title || '')))
  );
  const calendarYearMatch = `${activeArticle?.title || ''} ${activeTramite?.title || ''} ${
    activeTramite?.id || ''
  }`.match(/\b(20\d{2})\b/);
  const calendarInitialYear = calendarYearMatch ? Number.parseInt(calendarYearMatch[1], 10) : null;

  const rawArticleHtml =
    activeArticle?.body || `<p>${escapeHtml(activeArticle?.summary || '')}</p>`;
  const articleVideos =
    activeArticle && !isAcademicCalendarArticle ? extractYouTubeVideos(rawArticleHtml) : [];
  const sanitizedInputArticleHtml =
    articleVideos.length > 0 ? stripYouTubeIframes(rawArticleHtml) : rawArticleHtml;
  const simplifiedArticleHtml =
    activeArticle && !isAcademicCalendarArticle ? simplifyArticleHtml(sanitizedInputArticleHtml) : '';
  const isClearReadingArticle = Boolean(
    clearReadingMode && !showFullArticleText && simplifiedArticleHtml
  );
  const renderedArticleHtml = normalizeEmbeddedYouTubeHtml(
    isClearReadingArticle ? simplifiedArticleHtml : sanitizedInputArticleHtml
  );
  const articleToggleLabel = isClearReadingArticle ? 'Ver texto completo' : 'Ver resumen claro';

  const rawInstructions =
    typeof activeTramite?.rawInstructions === 'string' && activeTramite.rawInstructions.trim()
      ? activeTramite.rawInstructions.trim()
      : '';
  const fallbackInstructions =
    activeTramite?.instructions ||
    'Ingresa con tu correo institucional al portal de Duoc UC y sigue los pasos indicados en la sección correspondiente.';
  const displayedInstructions = clearReadingMode
    ? rawInstructions || simplifyText(fallbackInstructions, { maxSentences: 3, maxChars: 240 })
    : fallbackInstructions;

  const renderModalBody = () => {
    if (showSimulator) {
      return (
        <div className="flex-1 min-h-0 overflow-y-auto max-h-[82vh]">
          <Suspense
            fallback={
              <div className="p-12 text-center font-semibold text-slate-600">
                Cargando simulador de Toma de Ramos...
              </div>
            }
          >
            <TomaRamosSimulator onExit={() => setShowSimulator(false)} />
          </Suspense>
        </div>
      );
    }

    if (activeArticle) {
      if (isAcademicCalendarArticle) {
        return (
          /* =========================================================
             VISTA 1B: CALENDARIO ACADÉMICO ANUAL ESTRUCTURADO
             ========================================================= */
          <div
            ref={calendarScrollRef}
            className="flex-1 min-h-0 overflow-y-auto nexo-modal-scroll"
          >
            <AcademicCalendarViewer initialYear={calendarInitialYear} hideTitle />

            <div className="mx-4 sm:mx-8 mb-6 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
              <span>
                Fuente oficial institucional: Dirección de Registros Académicos Duoc UC.
              </span>
              <a
                href="https://www.duoc.cl/calendario-academico/"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-400 bg-slate-50 hover:bg-[#002B49] text-[#002B49] hover:text-white font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49]"
              >
                <span>Descargar calendario oficial en Duoc UC</span>
                <span className="sr-only"> (abre en nueva pestaña)</span>
              </a>
            </div>
          </div>
        );
      }

      return (
        /* =========================================================
           VISTA 1: GUÍA COMPLETA (LEER GUÍA SIN SALIR DE NEXO360)
           ========================================================= */
        <div className="flex-1 min-h-0 px-4 py-5 sm:p-8 space-y-5 sm:space-y-6 overflow-y-auto animate-fade-in">
          {/* Barra superior de navegación interna */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <button
              ref={articleBackButtonRef}
              type="button"
              onClick={handleCloseArticle}
              {...getVoiceProps(`Volver a ${activeTramite ? activeTramite.title : 'artículos'}`)}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#002B49] hover:text-[#001D33] rounded-lg px-2.5 -ml-2 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Volver a {activeTramite ? activeTramite.title : 'artículos'}</span>
            </button>

            {activeTramite?.link && (
              <a
                href={activeTramite.link}
                target="_blank"
                rel="noopener noreferrer"
                {...getVoiceProps(activeTramite.actionLabel || 'Ir al portal del trámite')}
                className="min-h-[44px] px-4 py-2 bg-[#002B49] hover:bg-[#001D33] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors shadow-2xs"
              >
                <span>{activeTramite.actionLabel || 'Ir al portal del trámite'}</span>
                <span className="sr-only"> (abre en nueva pestaña)</span>
              </a>
            )}
          </div>

          {/* Contenido principal de la guía */}
          <article className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5">
              <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
                <div
                  className="w-10 h-10 rounded-xl bg-amber-50 text-[#002B49] border border-amber-200 flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <BookOpen className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-500 inline-block mb-1">
                    Guía Oficial — Centro de Ayuda Duoc UC - Sede Alameda
                  </span>
                  <h3
                    {...getVoiceProps(activeArticle.title)}
                    className="text-base sm:text-lg font-bold text-slate-900 leading-snug"
                  >
                    {activeArticle.title}
                  </h3>
                </div>
              </div>

              {clearReadingMode && simplifiedArticleHtml && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-sky-50/80 border border-sky-200/80">
                  <span className="text-xs font-semibold text-[#002B49]">
                    {isClearReadingArticle
                      ? 'Lectura clara activa: pasos clave resumidos'
                      : 'Mostrando texto completo de la guía'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextFull = !showFullArticleText;
                      setShowFullArticleText(nextFull);
                      announce(
                        nextFull
                          ? 'Mostrando texto completo de la guía'
                          : 'Mostrando resumen en lectura clara'
                      );
                    }}
                    aria-pressed={showFullArticleText}
                    {...getVoiceProps(articleToggleLabel)}
                    className="min-h-[34px] px-3 py-1 bg-white hover:bg-slate-100 text-[#002B49] font-semibold text-xs rounded-lg border border-slate-300 transition-colors cursor-pointer"
                  >
                    {articleToggleLabel}
                  </button>
                </div>
              )}

              {/* Cuerpo del artículo renderizado con formato enriquecido y accesible */}
              <div
                className="nexo-article-prose prose prose-slate max-w-none text-slate-800 text-sm sm:text-base leading-relaxed font-normal
                  [&_p]:mb-3.5 [&_p]:leading-relaxed
                  [&_strong]:text-slate-950 [&_strong]:font-bold
                  [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_ul]:my-3
                  [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1.5 [&_ol]:my-3
                  [&_li]:leading-relaxed
                  [&_a]:text-[#002B49] hover:[&_a]:text-[#004473] dark:[&_a]:text-sky-300 dark:hover:[&_a]:text-sky-200 [&_a]:underline [&_a]:underline-offset-4 [&_a]:font-medium
                  [&_table]:w-full [&_table]:my-3 [&_table]:border [&_table]:border-slate-200 [&_table]:rounded-lg
                  [&_th]:bg-slate-100 [&_th]:p-2.5 [&_th]:text-left [&_th]:font-bold [&_th]:border-b [&_th]:border-slate-200
                  [&_td]:p-2.5 [&_td]:border-b [&_td]:border-slate-100
                  [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:mt-4 [&_h2]:mb-2
                  [&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-slate-900 [&_h3]:mt-3 [&_h3]:mb-1.5"
                dangerouslySetInnerHTML={{
                  __html: renderedArticleHtml,
                }}
              />

              {articleVideos.length > 0 && (
                <section
                  aria-labelledby="article-video-heading"
                  className="pt-5 border-t border-slate-200 space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <Video className="w-5 h-5 text-[#002B49] shrink-0" aria-hidden="true" />
                    <h4
                      id="article-video-heading"
                      {...getVoiceProps(
                        articleVideos.length > 1
                          ? `Videos tutoriales oficiales sobre ${activeArticle.title}`
                          : `Video tutorial oficial sobre ${activeArticle.title}`
                      )}
                      className="text-sm sm:text-base font-bold text-[#002B49]"
                    >
                      {articleVideos.length > 1
                        ? 'Videos tutoriales oficiales'
                        : 'Video tutorial oficial'}
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 gap-5">
                    {articleVideos.map((video, idx) => {
                      const videoLabel =
                        articleVideos.length > 1
                          ? `Video tutorial ${idx + 1}: ${activeArticle.title}`
                          : `Video tutorial: ${activeArticle.title}`;
                      return (
                        <div key={video.id} className="w-full max-w-[820px] mx-auto">
                          <YouTubeTutorialPlayer
                            embedUrl={video.embedUrl}
                            watchUrl={video.watchUrl}
                            title={videoLabel}
                            voiceProps={getVoiceProps(videoLabel)}
                            fallbackAriaLabel={`Enlace directo al ${videoLabel}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>

            {/* Otras guías relacionadas de este apartado si existen */}
            {activeTramite?.articles && activeTramite.articles.length > 1 && (
              <div className="space-y-3 pt-2">
                <h4
                  {...getVoiceProps(`Otras guías de ${activeTramite.title}`)}
                  className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>Otras guías de {activeTramite.title}</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeTramite.articles
                    .filter((art) => art.id !== activeArticle.id)
                    .slice(0, 4)
                    .map((art) => (
                      <button
                        key={art.id || art.title}
                        type="button"
                        onClick={() => handleOpenArticle(art)}
                        {...getVoiceProps(`Leer guía relacionada: ${art.title}`)}
                        className="p-3 text-left bg-white hover:bg-slate-50 border border-slate-200/90 rounded-xl transition-colors flex items-center justify-between gap-2 group cursor-pointer"
                      >
                        <span className="text-xs font-semibold text-slate-800 group-hover:text-[#002B49] line-clamp-1">
                          {art.title}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#002B49] shrink-0" aria-hidden="true" />
                      </button>
                    ))}
                </div>
              </div>
            )}

          </article>
        </div>
      );
    }

    if (activeTramite) {
      const hasRelatedArticles =
        Array.isArray(activeTramite.articles) && activeTramite.articles.length > 0;
      return (
        /* =========================================================
           VISTA 2: DETALLE DEL TRÁMITE / APARTADO (2 COLUMNAS RESPONSIVAS)
           ========================================================= */
        <div className="flex-1 min-h-0 p-4 sm:p-6 lg:p-8 space-y-5 overflow-y-auto nexo-modal-scroll animate-fade-in">
          <div className="space-y-5">
            {/* Simulador de Toma de Ramos & Acceso Oficial al Portal Real */}
            {activeTramite.id === 'inscripcion-asignaturas' && (
              <div className="p-5 bg-slate-50/80 border border-slate-200 rounded-2xl flex flex-col gap-4 shadow-xs">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-[#002B49] uppercase tracking-wider block">
                      Portal Oficial — Toma de Ramos y Modificación de Asignaturas
                    </span>
                    <p className="text-xs sm:text-sm text-slate-700 mt-1 leading-relaxed font-normal">
                      Accede a Experiencia Vivo de Duoc UC (Sede Alameda) para realizar tu inscripción o modificación real de asignaturas: <strong className="font-semibold text-[#002B49]">Inicia sesión → Menú lateral → Inscripción de Asignaturas</strong>.
                    </p>
                  </div>
                  <a
                    href="https://portalinsc.duoc.cl/webdynpro/dispatcher/duoc.com.student/sicol/StudentSicol?inportal=xi#"
                    target="_blank"
                    rel="noopener noreferrer"
                    {...getVoiceProps('Ir a Toma de Ramos Oficial')}
                    className="min-h-[44px] px-5 py-2.5 bg-[#002B49] hover:bg-[#001D33] text-white font-medium text-xs sm:text-sm rounded-xl shrink-0 flex items-center gap-2 shadow-xs transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB81C]"
                  >
                    <span>Ir a Toma de Ramos Oficial</span>
                    <span className="sr-only"> (abre en nueva pestaña)</span>
                  </a>
                </div>

                <div className="pt-3 border-t border-slate-200/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-slate-800 block">
                      ¿Deseas practicar antes? Simulador de Toma de Ramos y Modificación
                    </span>
                    <p className="text-xs text-slate-500 font-normal">
                      Entrena la Toma de Ramos desde cero o la Modificación de Asignaturas (eliminar/cambiar secciones) con la interfaz fiel de SICOL y tu Boletín de Carga Académica.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof onOpenSimulator === 'function') {
                        announce('Abriendo vista completa del simulador de Toma de Ramos y Modificación de Asignaturas', 'polite');
                        onOpenSimulator();
                        return;
                      }
                      setShowSimulator(true);
                      announce('Abriendo simulador de Toma de Ramos y Modificación de Asignaturas', 'polite');
                    }}
                    {...getVoiceProps('Practicar en el simulador de Toma de Ramos')}
                    className="min-h-[44px] px-4 py-2 bg-[#FFB81C] hover:bg-amber-400 text-slate-950 font-medium text-xs sm:text-sm rounded-xl shrink-0 flex items-center gap-2 shadow-xs transition-all active:scale-[0.98]"
                  >
                    <Package className="w-4 h-4 text-slate-950" aria-hidden="true" />
                    <span>Practicar en el simulador</span>
                  </button>
                </div>
              </div>
            )}

            {/* Disposición a dos columnas: Izquierda instrucciones y CTA (DOM primero), Derecha artículos relacionados */}
            <div className={hasRelatedArticles ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-stretch' : 'space-y-6'}>
              {/* Columna Izquierda: Cómo realizar este trámite */}
              <section
                aria-labelledby="modal-steps-heading"
                {...getVoiceProps(`Cómo realizar este trámite. ${displayedInstructions}`)}
                className={`${hasRelatedArticles ? 'lg:col-span-6 h-full lg:h-[min(64vh,580px)] lg:overflow-hidden ' : 'lg:max-h-[min(64vh,580px)] lg:overflow-hidden '}bg-slate-50/80 p-5 sm:p-6 lg:p-7 rounded-2xl border border-slate-200/80 flex flex-col gap-4 min-w-0`}
              >
                <div className="flex items-center gap-2.5 shrink-0">
                  <div
                    className="w-9 h-9 rounded-xl bg-[#002B49] text-[#FFB81C] flex items-center justify-center shrink-0"
                    aria-hidden="true"
                  >
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <h3 id="modal-steps-heading" className="text-base sm:text-lg font-bold text-slate-900">
                    Cómo realizar este trámite
                  </h3>
                </div>

                <div
                  aria-label="Pasos para realizar este trámite"
                  className="min-h-0 overflow-y-auto nexo-modal-scroll pr-1 rounded-xl"
                >
                  {(() => {
                    const steps = displayedInstructions
                      .split('\n')
                      .map((line) => line.trim())
                      .filter((line) => line.length > 0)
                      .map((line) => {
                        const match = line.match(/^(\d+)[\.\:\)]\s*(.*)/);
                        if (match) {
                          return { number: Number.parseInt(match[1], 10), text: match[2] };
                        }
                        return { text: line };
                      });

                    let stepCounter = 0;
                    return (
                      <ol className="space-y-3">
                        {steps.map((step, idx) => {
                          const stepNum = step.number || ++stepCounter;
                          const stepText = step.text || step;
                          return (
                            <li
                              key={`${idx}-${stepNum}`}
                              className="flex gap-3 p-3.5 bg-white rounded-xl border border-slate-200/80 shadow-xs min-w-0"
                            >
                              <span
                                className="flex-shrink-0 w-7 h-7 rounded-full bg-[#002B49] text-[#FFB81C] font-bold text-xs flex items-center justify-center"
                                aria-label={`Paso ${stepNum}`}
                              >
                                {stepNum}
                              </span>
                              <div className="flex-1 min-w-0 pt-0.5">
                                <p className="text-slate-700 leading-relaxed text-sm sm:text-base whitespace-pre-wrap break-words">
                                  {stepText}
                                </p>
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    );
                  })()}
                </div>

                {/* Acción principal centrada horizontalmente y equidistante entre pasos y nota */}
                <div className="grow shrink-0 flex flex-wrap items-center justify-center gap-3 py-2 min-w-0">
                  {activeTramite.id === 'calendario-academico-2026' ? (
                    <>
                      <a
                        href="https://www.duoc.cl/calendario-academico/"
                        target="_blank"
                        rel="noopener noreferrer"
                        {...getVoiceProps('Ver Calendario Académico oficial de Duoc UC')}
                        className="min-h-[44px] px-5 py-2.5 bg-[#002B49] hover:bg-[#001D33] text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs inline-flex items-center justify-center gap-2 text-center transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-2"
                      >
                        <span>Ver Calendario Académico</span>
                        <span className="sr-only"> (abre en nueva pestaña)</span>
                      </a>
                      <a
                        href="https://www.duoc.cl/wp-content/uploads/2026/05/NUEVO-REGLAMENTO-ACADEMICO_20260525.pdf"
                        target="_blank"
                        rel="noopener noreferrer"
                        {...getVoiceProps('Ver Reglamento Académico oficial de Duoc UC')}
                        className="min-h-[44px] px-5 py-2.5 bg-white hover:bg-slate-100 text-[#002B49] border border-[#002B49]/30 rounded-xl text-xs sm:text-sm font-semibold shadow-xs inline-flex items-center justify-center gap-2 text-center transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-2"
                      >
                        <span>Ver Reglamento Académico</span>
                        <span className="sr-only"> (abre en nueva pestaña)</span>
                      </a>
                    </>
                  ) : (
                    <a
                      href={
                        activeTramite.id === 'inscripcion-asignaturas'
                          ? 'https://portalinsc.duoc.cl/webdynpro/dispatcher/duoc.com.student/sicol/StudentSicol?inportal=xi#'
                          : activeTramite.link || activeTramite.directUrl || 'https://www.duoc.cl'
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      {...getVoiceProps(activeTramite.actionLabel || 'Ir al portal oficial para este trámite')}
                      className="mx-auto min-h-[44px] px-6 py-2.5 bg-[#002B49] hover:bg-[#001D33] text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs inline-flex items-center justify-center gap-2 text-center transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-2"
                    >
                      <span>{activeTramite.actionLabel || 'Ir al portal oficial para este trámite'}</span>
                      <span className="sr-only"> (abre en nueva pestaña)</span>
                    </a>
                  )}
                </div>

                <div className="shrink-0 pt-3 border-t border-slate-200/70 flex items-start gap-2.5 text-xs text-slate-600">
                  <CheckCircle className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="min-w-0 break-words">
                    Recuerda tener tu sesión iniciada con tu cuenta institucional (@duocuc.cl) de Sede Alameda.
                  </span>
                </div>
              </section>

              {/* Columna Derecha: Artículos de ayuda relacionados */}
              {hasRelatedArticles && (
                <section
                  aria-labelledby="modal-articles-heading"
                  className="lg:col-span-6 h-full lg:h-[min(64vh,580px)] lg:overflow-hidden bg-slate-50/80 p-5 sm:p-6 lg:p-7 rounded-2xl border border-slate-200/80 flex flex-col gap-4 min-w-0"
                >
                  <div className="space-y-1 shrink-0">
                    <h3
                      id="modal-articles-heading"
                      {...getVoiceProps(`Artículos de ayuda relacionados: ${activeTramite.articles.length}`)}
                      className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2"
                    >
                      <span
                        className="w-9 h-9 rounded-xl bg-[#002B49] text-[#FFB81C] flex items-center justify-center shrink-0"
                        aria-hidden="true"
                      >
                        <FileText className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span>Artículos de ayuda relacionados ({activeTramite.articles.length})</span>
                    </h3>
                    <p className="text-xs text-slate-600 pl-11">
                      Haz clic en Leer guía para abrir la información
                    </p>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto nexo-modal-scroll rounded-2xl border border-slate-200 bg-white shadow-xs">
                    <ul className="divide-y divide-slate-200/80">
                      {activeTramite.articles.map((art) => {
                        const artKey = art.id || art.title;
                        const artSummary = art.summary
                          ? simplifyText(art.summary, {
                              maxSentences: clearReadingMode ? 1 : 2,
                              maxChars: clearReadingMode ? 120 : 155,
                            })
                          : '';
                        return (
                          <li
                            key={artKey}
                            className="p-4 sm:p-5 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 group min-w-0"
                          >
                            <div className="space-y-1.5 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => handleOpenArticle(art)}
                                {...getVoiceProps(`Leer guía: ${art.title}`)}
                                className="text-left font-semibold text-slate-900 text-xs sm:text-sm hover:text-[#002B49] hover:underline cursor-pointer break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] rounded"
                              >
                                {art.title}
                              </button>
                              {artSummary && (
                                <p className="text-xs text-slate-600 leading-relaxed break-words">
                                  {artSummary}
                                </p>
                              )}
                            </div>

                            {/* Botón "Leer guía" que abre la guía directamente en Nexo360 */}
                            <button
                              ref={(node) => {
                                if (node) {
                                  articleTriggerRefs.current.set(artKey, node);
                                } else {
                                  articleTriggerRefs.current.delete(artKey);
                                }
                              }}
                              type="button"
                              onClick={() => handleOpenArticle(art)}
                              aria-label={`Leer guía: ${art.title}`}
                              {...getVoiceProps(`Leer guía: ${art.title}`)}
                              className="min-h-[44px] min-w-[44px] px-4 py-2 bg-[#EDF4FB] hover:bg-[#002B49] text-[#002B49] hover:text-white border border-[#BFD5EA] font-semibold text-xs rounded-xl shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-colors self-start sm:self-center cursor-pointer shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-2"
                            >
                              <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Leer guía</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      /* =========================================================
         VISTA 3: LISTA DE TRÁMITES DE LA CATEGORÍA
         ========================================================= */
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-8 space-y-4 animate-fade-in">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {category.submodules.map((sub) => {
            const subDescription = clearReadingMode
              ? simplifyText(sub.description, { maxSentences: 1, maxChars: 130 })
              : sub.description;
            const subVoiceProps = getVoiceProps(`${sub.title}. ${subDescription}`);
            return (
              <article
                key={sub.id}
                {...subVoiceProps}
                onFocus={(event) => {
                  if (event.target === event.currentTarget) {
                    subVoiceProps.onFocus(event);
                  }
                }}
                className="bg-slate-50/70 hover:bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-5 flex flex-col justify-between transition-all duration-200 hover:shadow-md group"
              >
                <div>
                  <h3 className="font-bold text-base text-slate-900 group-hover:text-[#002B49] transition-colors mb-1.5">
                    {sub.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-600 mb-3 leading-relaxed">
                    {subDescription}
                  </p>

                  {((sub.articles && sub.articles.length > 0) ||
                    (sub.estimatedDays !== undefined && sub.estimatedDays !== null)) && (
                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                      {sub.articles && sub.articles.length > 0 && (
                        <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full inline-block">
                          {sub.articles.length} {sub.articles.length === 1 ? 'guía oficial' : 'guías oficiales'}
                        </span>
                      )}
                      {sub.estimatedDays !== undefined && sub.estimatedDays !== null && (
                        <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full inline-block">
                          {sub.estimatedDays > 0 ? `${sub.estimatedDays} días hábiles` : 'Inmediato'}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200/60 mt-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectTramite(sub)}
                    {...getVoiceProps(`Ver guías e instrucciones de ${sub.title}`)}
                    className="w-full min-h-[40px] py-2 px-4 bg-white group-hover:bg-[#002B49] text-slate-800 group-hover:text-white border border-slate-200/90 group-hover:border-[#002B49] rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors duration-200 active:scale-[0.98] cursor-pointer"
                  >
                    <span>Ver guías e instrucciones</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  };

  const isTwoColumnTramiteView = Boolean(
    activeTramite &&
      !activeArticle &&
      !showSimulator &&
      Array.isArray(activeTramite.articles) &&
      activeTramite.articles.length > 0
  );

  const isWideModalView = isTwoColumnTramiteView || Boolean(activeArticle);

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      aria-describedby="modal-description"
      className="nexo-glass-backdrop fixed inset-0 z-50 overflow-y-auto flex items-start sm:items-center justify-center p-3 pb-20 sm:p-6 sm:pb-4"
    >
      <div
        ref={modalRef}
        className={`nexo-glass-modal relative ${
          isWideModalView ? 'w-[94vw] max-w-[1320px]' : 'w-full max-w-4xl'
        } rounded-2xl border overflow-hidden flex flex-col max-h-[calc(100dvh-7.5rem)] sm:max-h-[92vh] my-0 sm:my-auto`}
      >
        {/* Cabecera institucional limpia y calmada */}
        <header className="nexo-glass-header relative z-10 bg-[#F5F9FF] text-slate-900 px-4 py-3 sm:px-8 sm:py-5 flex items-start justify-between border-b border-slate-200 shrink-0">
          <div className="pr-2 min-w-0 flex-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#002B49] block mb-1 truncate sm:whitespace-normal">
              {eyebrow}
            </span>
            <h2
              id="modal-title"
              style={!reducedMotion && hasSharedTitleTransition ? { viewTransitionName: 'nexo-guide-title' } : undefined}
              {...getVoiceProps(`${title}. ${description}`)}
              className="text-base sm:text-2xl font-bold tracking-tight text-slate-900 leading-snug"
            >
              {title}
            </h2>
            <p
              id="modal-description"
              className="text-slate-700 text-xs sm:text-sm mt-1 leading-relaxed"
            >
              {description}
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            {...getVoiceProps('Cerrar ventana')}
            className="min-h-[44px] min-w-[44px] p-2 text-slate-500 hover:text-[#001B2E] hover:bg-[#EAF2FA] rounded-xl transition-colors ml-3 sm:ml-4 shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        {/* CUERPO DEL MODAL */}
        <div className={`bg-white flex-1 min-h-0 flex flex-col overflow-hidden ${!reducedMotion ? 'nexo-modal-body-enter' : ''}`}>
          {renderModalBody()}
        </div>

        {/* Pie del Modal */}
        <footer className="nexo-glass-footer px-4 py-2.5 sm:px-8 sm:py-3.5 border-t flex flex-wrap items-center justify-between gap-2 sm:gap-4 text-xs text-slate-600 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Info className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <span className="truncate sm:whitespace-normal">Centro de Ayuda — Duoc UC - Sede Alameda</span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 min-w-0 max-w-full">
            {activeTramite && !activeArticle && !showSimulator && (
              <button
                type="button"
                onClick={() => setActiveTramite(null)}
                aria-label={`Ver todos los temas de ${category.title}`}
                {...getVoiceProps(`Ver todos los temas de ${category.title}`)}
                className="min-h-[44px] min-w-[44px] max-w-full px-4 py-2 bg-[#EAF2FA] hover:bg-[#002B49] text-[#002B49] hover:text-white font-semibold text-xs rounded-xl border-2 border-[#002B49] inline-flex items-center justify-center gap-2 text-center transition-colors cursor-pointer shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-2"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="break-words">Ver todos los temas de {category.title}</span>
              </button>
            )}
            {activeArticle && (
              <button
                ref={isAcademicCalendarArticle ? articleBackButtonRef : undefined}
                type="button"
                onClick={handleCloseArticle}
                aria-label="Volver a guías"
                {...getVoiceProps('Volver a guías')}
                className="min-h-[44px] min-w-[44px] px-4 py-2 bg-[#EAF2FA] hover:bg-[#002B49] text-[#002B49] hover:text-white font-semibold text-xs rounded-xl border-2 border-[#002B49] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-2"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Volver a guías</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana"
              {...getVoiceProps('Cerrar')}
              className="min-h-[44px] min-w-[44px] px-4 py-2 bg-white hover:bg-rose-50 text-slate-900 hover:text-rose-900 font-semibold text-xs rounded-xl border-2 border-slate-500 hover:border-rose-700 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002B49] focus-visible:ring-offset-2"
            >
              <X className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Cerrar</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );

  // Portal en document.body para preservar position: fixed frente a filters en #nexo-cb-canvas
  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
