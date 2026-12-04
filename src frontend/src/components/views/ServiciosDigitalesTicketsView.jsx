import React from 'react';
import {
  Laptop,
  LifeBuoy,
  Phone,
  Mail,
  KeyRound,
  Wifi,
  FileCheck,
  BookOpen,
} from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';
import { DEFAULT_CAMPUS } from '../../utils/studentUtils';

export const ServiciosDigitalesTicketsView = () => {
  const { getVoiceProps } = useAccessibility();

  const serviciosAtendidos = [
    {
      titulo: 'Cuentas y contraseñas',
      icono: KeyRound,
      desc: 'Recuperación de clave institucional @duocuc.cl, desbloqueo de acceso y configuración de Microsoft Authenticator.',
    },
    {
      titulo: 'Aula Virtual AVA',
      icono: Laptop,
      desc: 'Consultas sobre visualización de asignaturas inscritas, carga de evaluaciones o acceso a salas de clases virtuales.',
    },
    {
      titulo: `Red WiFi en ${DEFAULT_CAMPUS}`,
      icono: Wifi,
      desc: `Asistencia para conectar tus dispositivos a la red WiFi estudiantil DUOC_ACADEMIC y Eduroam dentro de ${DEFAULT_CAMPUS}.`,
    },
    {
      titulo: 'Software estudiantil',
      icono: FileCheck,
      desc: 'Activación de licencias gratuitas de Microsoft 365 (Word, Excel, Teams), Azure Dev Tools y software académico.',
    },
  ];

  return (
    <section aria-labelledby="tickets-view-title" className="space-y-8 w-full max-w-full">
      {/* 1. Banda Hero Estandarizada con Degradado Metalizado Duoc */}
      <div className="duoc-banner-metallic relative -mx-4 sm:-mx-6 lg:-mx-10 min-h-[248px] md:min-h-[232px] flex flex-col justify-center px-4 sm:px-6 lg:px-10 py-6 lg:py-7 text-white overflow-hidden">
        <div className="nexo-hero-grid absolute inset-0 pointer-events-none" aria-hidden="true" />

        <div className="nexo-fluid-container relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-3xl min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-block w-6 h-0.5 bg-[#FFB800]" aria-hidden="true" />
              <p className="text-xs font-semibold text-slate-200">
                Mesa de Servicios Digitales — Duoc UC {DEFAULT_CAMPUS}
              </p>
            </div>
            <h2
              id="tickets-view-title"
              {...getVoiceProps(`Servicios Digitales y tickets de ayuda, Duoc UC ${DEFAULT_CAMPUS}`)}
              className="nexo-fluid-banner-title font-extrabold tracking-tight text-white leading-tight"
            >
              Servicios Digitales y tickets de ayuda
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 max-w-2xl leading-relaxed">
              Solicita ayuda para tu correo institucional, AVA Blackboard, verificación en dos pasos (MFA), licencias y WiFi en {DEFAULT_CAMPUS}.
            </p>
          </div>

          <div className="shrink-0 flex flex-wrap items-center gap-2.5">
            <a
              href="https://centroayuda.duoc.cl/hc/es-419/requests/new?ticket_form_id=31306954742157"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Abrir formulario oficial de tickets de Servicios Digitales en el Centro de Ayuda Duoc UC (nueva pestaña)"
              {...getVoiceProps('Crear ticket en Servicios Digitales del Centro de Ayuda Duoc UC')}
              className="min-h-[44px] px-5 py-2.5 bg-[#FFB800] hover:bg-[#E6A500] text-[#001B2E] rounded-xl font-bold text-xs sm:text-sm inline-flex items-center gap-2 shadow-xs transition-all motion-reduce:transition-none active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#FFB800]"
            >
              <span>Crear ticket en Servicios Digitales</span>
              <span className="sr-only"> (abre en nueva pestaña)</span>
            </a>

            <a
              href="https://centrodeayudaonline.duoc.cl/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Abrir Centro de Ayuda para estudiantes Online (nueva pestaña)"
              {...getVoiceProps('Ir a Centro de Ayuda para estudiantes Online')}
              className="nexo-glass-on-dark min-h-[44px] px-4 py-2.5 hover:bg-white/15 text-white rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center gap-2 border transition-all motion-reduce:transition-none active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#FFB800]"
            >
              <span>Centro de Ayuda Online</span>
              <span className="sr-only"> (abre en nueva pestaña)</span>
            </a>
          </div>
        </div>
      </div>

      {/* 2. Áreas de atención en franja plana con divisores */}
      <article className="nexo-fluid-container space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#002B49] text-[#FFB800] flex items-center justify-center shrink-0" aria-hidden="true">
            <LifeBuoy className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3
              {...getVoiceProps('¿En qué te puede ayudar Servicios Digitales?')}
              className="text-lg font-bold text-[#001B2E]"
            >
              ¿En qué te puede ayudar Servicios Digitales?
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Consultas frecuentes atendidas por el Equipo de Servicios Digitales en {DEFAULT_CAMPUS}.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#E2ECF5] border border-[#D5E2EE] rounded-xl bg-white overflow-hidden shadow-[0_2px_10px_-4px_rgba(0,43,73,0.06)]">
          {serviciosAtendidos.map((item) => {
            const Icon = item.icono;
            return (
              <div
                key={item.titulo}
                {...getVoiceProps(`${item.titulo}. ${item.desc}`)}
                className="h-full min-w-0 p-5 sm:p-6 flex flex-col justify-between hover:bg-[#F2F7FC] transition-colors motion-reduce:transition-none"
              >
                <div>
                  <div className="w-9 h-9 rounded-lg bg-[#F2F7FC] border border-[#D5E2EE] text-[#002B49] flex items-center justify-center mb-3" aria-hidden="true">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <h4 className="font-bold text-[#001B2E] text-sm sm:text-base mb-1.5">
                    {item.titulo}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </article>

      {/* 3. Instrucciones y canales de contacto */}
      <div className="nexo-fluid-container grid grid-cols-1 md:grid-cols-12 gap-5">
        <article
          {...getVoiceProps(
            `Cómo ingresar un ticket paso a paso. 1. Selecciona Crear ticket en Servicios Digitales. 2. Ingresa con tu correo institucional. 3. Elige la categoría. 4. Indica que perteneces a ${DEFAULT_CAMPUS}. 5. Recibirás un número de seguimiento.`
          )}
          className="md:col-span-7 bg-slate-50/80 p-5 sm:p-6 rounded-2xl border border-slate-200/80 space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl bg-[#002B49] text-[#FFB81C] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <BookOpen className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Cómo ingresar un ticket paso a paso
            </h3>
          </div>
          <ol className="space-y-3">
            {[
              <>
                Selecciona el botón <strong className="text-[#002B49]">Crear ticket en Servicios Digitales</strong> para abrir el formulario oficial en el Centro de Ayuda.
              </>,
              <>
                Ingresa con tu correo <strong className="text-[#002B49]">@duocuc.cl</strong> y tu contraseña.
              </>,
              <>
                Elige la categoría que mejor describa tu problema (correo, AVA, clave o software).
              </>,
              <>
                Explica brevemente lo que ocurre e indica que perteneces a <strong className="text-[#002B49]">{DEFAULT_CAMPUS}</strong>. Puedes adjuntar una captura de pantalla si lo deseas.
              </>,
              <>
                Recibirás un número de seguimiento en tu correo para revisar la respuesta del Equipo de Servicios Digitales.
              </>,
            ].map((stepNode, idx) => (
              <li
                key={idx}
                className="flex gap-3 p-3 bg-white rounded-xl border border-slate-200/80 shadow-xs"
              >
                <span
                  className="flex-shrink-0 w-7 h-7 rounded-full bg-[#002B49] text-[#FFB81C] font-bold text-xs flex items-center justify-center"
                  aria-label={`Paso ${idx + 1}`}
                >
                  {idx + 1}
                </span>
                <div className="flex-1 min-w-0 pt-0.5">
                  <p className="text-slate-700 leading-relaxed text-sm sm:text-base">
                    {stepNode}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </article>

        <aside className="md:col-span-5 bg-white rounded-xl border border-slate-200 p-6 sm:p-7 space-y-2">
          <h3
            {...getVoiceProps(`Contacto directo en ${DEFAULT_CAMPUS}`)}
            className="text-base sm:text-lg font-bold text-[#001B2E] border-b border-slate-200 pb-3"
          >
            Contacto directo
          </h3>
          <div className="divide-y divide-slate-200 text-xs sm:text-sm">
            <div className="flex items-start gap-3 py-4">
              <Phone className="w-4 h-4 text-[#002B49] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span className="font-semibold text-slate-900 block">Teléfono Mesa de Servicios</span>
                <div className="flex flex-col gap-1.5 mt-1.5">
                  <a
                    href="tel:+56233844555"
                    {...getVoiceProps('Llamar a Mesa de Servicios +56 2 3384 4555')}
                    className="font-mono text-[#002B49] font-bold text-sm hover:underline rounded inline-block"
                  >
                    +56 2 3384 4555
                  </a>
                  <a
                    href="https://wa.me/56232394230"
                    target="_blank"
                    rel="noopener noreferrer"
                    {...getVoiceProps('WhatsApp Mesa de Servicios +56 2 3239 4230')}
                    className="font-mono text-[#002B49] font-bold text-sm hover:underline rounded inline-block"
                  >
                    WhatsApp: +56 2 3239 4230
                  </a>
                  <span className="text-xs text-slate-500 block">
                    Llamadas salientes desde: <span className="font-mono">+56 600 088 2100</span>
                  </span>
                  <span className="text-xs text-slate-500 block">
                    Asistencia telefónica para estudiantes de {DEFAULT_CAMPUS}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 py-4">
              <Mail className="w-4 h-4 text-[#002B49] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-2.5">
                <span className="font-semibold text-slate-900 block">Correo de Servicios Digitales</span>
                <div>
                  <span className="text-xs font-bold text-slate-900 block">
                    Servicios Digitales Sede Alameda (Principal)
                  </span>
                  <a
                    href="mailto:sd_al@duoc.cl"
                    {...getVoiceProps('Enviar correo a Servicios Digitales Sede Alameda Principal sd_al@duoc.cl')}
                    className="font-mono text-[#002B49] font-extrabold text-sm sm:text-base hover:underline rounded mt-0.5 inline-block break-all focus-visible:outline-2 focus-visible:outline-[#FFB800]"
                  >
                    sd_al@duoc.cl
                  </a>
                </div>
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-xs font-medium text-slate-600 block">
                    Mesa de Servicios Central
                  </span>
                  <a
                    href="mailto:mesadeservicios@duoc.cl"
                    {...getVoiceProps('Enviar correo a Mesa de Servicios Central mesadeservicios@duoc.cl')}
                    className="font-mono text-[#002B49] font-semibold text-xs sm:text-sm hover:underline rounded mt-0.5 inline-block break-all focus-visible:outline-2 focus-visible:outline-[#FFB800]"
                  >
                    mesadeservicios@duoc.cl
                  </a>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
};
