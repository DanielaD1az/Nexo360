import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAccessibility } from '../../context/AccessibilityContext';
import { DemoAccountsSelector } from './DemoAccountsSelector';

export const LoginForm = ({ onDirectSuccess, onForgotPassword }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isDemoLoading, setIsDemoLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const { announce, getVoiceProps, clearReadingMode } = useAccessibility();

  const handleQuickSelect = async (user) => {
    setEmail(user.email);
    setPassword('');
    setErrorMessage('');
    const name = user.fullName || user.nombre || user.label || user.email;
    const role = user.roleLabel || user.roleTag || user.role || 'Usuario';
    announce(`Cuenta demo seleccionada: ${name} (${role}). Iniciando sesión de prueba...`, 'polite');

    setIsDemoLoading(true);
    try {
      const res = await api.ssoLogin({ email: user.email });
      if (res?.success && res.token && res.user) {
        announce(`Bienvenido/a a Nexo360, ${res.user.nombre || res.user.fullName}`, 'polite');
        onDirectSuccess(res.token, res.user);
        return;
      }
      const msg = res?.message || 'El acceso rápido demo no está habilitado en este entorno.';
      setErrorMessage(msg);
      announce(msg, 'assertive');
    } catch (err) {
      const msg = err?.message || 'No se pudo iniciar sesión con la cuenta de prueba seleccionada.';
      setErrorMessage(msg);
      announce(msg, 'assertive');
    } finally {
      setIsDemoLoading(false);
    }
  };

  /**
   * Inicio de sesión institucional nativo con correo y contraseña cifrada (bcrypt)
   */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!email.trim() || !password) {
      const msg = 'Por favor ingresa tu correo institucional y contraseña.';
      setErrorMessage(msg);
      announce(msg, 'assertive');
      return;
    }

    setIsLoading(true);
    announce('Verificando credenciales en la base de datos de Nexo360...', 'polite');

    try {
      const res = await api.login(email.trim().toLowerCase(), password);

      if (res?.success && res.token && res.user) {
        announce(`Bienvenido/a a Nexo360, ${res.user.nombre || res.user.fullName}`, 'polite');
        onDirectSuccess(res.token, res.user);
        return;
      }

      const msg = res?.message || 'Credenciales incorrectas. Verifique su correo y clave.';
      setErrorMessage(msg);
      announce(msg, 'assertive');
      setIsLoading(false);
    } catch (err) {
      console.error('Error durante el inicio de sesión:', err);
      const msg =
        err?.message ||
        'Error de conexión con la base de datos institucional. Intente nuevamente en unos instantes.';
      setErrorMessage(msg);
      announce(msg, 'assertive');
      setIsLoading(false);
    }
  };

  return (
    <section aria-labelledby="login-form-title" className="w-full max-w-[440px] mx-auto">
      <div className="rounded-2xl border border-[#C9DAEC] bg-white shadow-md overflow-hidden">
        {/* Cabecera institucional Nexo360 (#001B2E / #002B49 + acento #FFB800) */}
        <div className="duoc-banner-metallic relative px-6 py-5 sm:px-8 sm:py-6 text-white border-b-2 border-[#FFB800] overflow-hidden">
          <div className="nexo-hero-grid absolute inset-0 pointer-events-none" aria-hidden="true" />
          <div className="relative z-10 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-block w-5 h-0.5 bg-[#FFB800] shrink-0" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200">
                Acceso institucional
              </span>
            </div>
            <h1 id="login-form-title" className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              Iniciar sesión
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-100 leading-relaxed">
              {clearReadingMode
                ? 'Ingresa con tu correo y contraseña institucional Duoc UC.'
                : 'Ingresa con tu cuenta institucional de Duoc UC • Sede Alameda.'}
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-4">
          {errorMessage && (
            <div
              id="login-error-alert"
              role="alert"
              aria-live="assertive"
              className="p-3 bg-rose-50 border-l-4 border-rose-700 rounded-lg text-rose-950 text-xs sm:text-sm font-semibold flex items-start gap-2.5 shadow-2xs"
            >
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Formulario de Login nativo */}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs sm:text-sm font-bold text-[#001B2E]"
              >
                Correo institucional
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrorMessage('');
                }}
                placeholder="ejemplo@duocuc.cl"
                aria-invalid={errorMessage ? 'true' : 'false'}
                {...getVoiceProps(
                  `Correo institucional${email ? `, ${email}` : ', campo vacío'}`
                )}
                className="w-full min-h-[44px] px-3.5 py-2.5 border border-slate-300 text-[#001B2E] text-sm rounded-xl bg-white transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB800] focus:border-[#002B49] placeholder:text-slate-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs sm:text-sm font-bold text-[#001B2E]"
              >
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMessage('');
                  }}
                  placeholder="Ingresa tu contraseña"
                  aria-invalid={errorMessage ? 'true' : 'false'}
                  {...getVoiceProps('Contraseña institucional')}
                  className="w-full min-h-[44px] px-3.5 py-2.5 pr-12 border border-slate-300 text-[#001B2E] text-sm rounded-xl bg-white transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB800] focus:border-[#002B49] placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  aria-pressed={showPassword}
                  {...getVoiceProps(showPassword ? 'Ocultar contraseña' : 'Ver contraseña')}
                  className="absolute inset-y-0 right-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-[#001B2E] rounded-r-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB800] cursor-pointer transition-colors motion-reduce:transition-none"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <div className="flex justify-end pt-0.5">
                <button
                  type="button"
                  onClick={() => onForgotPassword?.(email.trim().toLowerCase())}
                  {...getVoiceProps('¿Olvidaste tu contraseña? Recuperar acceso')}
                  className="min-h-[44px] px-2.5 py-1.5 text-xs font-bold text-[#002B49] hover:text-[#001B2E] hover:underline rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB800] cursor-pointer transition-colors motion-reduce:transition-none"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading || isDemoLoading}
              aria-busy={isLoading || isDemoLoading}
              {...getVoiceProps('Ingresar al portal institucional')}
              className="w-full min-h-[46px] px-4 py-2.5 bg-[#002B49] hover:bg-[#001B2E] text-white font-bold text-sm rounded-xl border border-[#001B2E] transition-colors motion-reduce:transition-none flex items-center justify-center gap-2 shadow-xs focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB800] cursor-pointer disabled:opacity-60"
            >
              {isLoading || isDemoLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none text-[#FFB800]" aria-hidden="true" />
                  <span>{isDemoLoading ? 'Iniciando sesión de prueba...' : 'Ingresando...'}</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-[#FFB800]" aria-hidden="true" />
                  <span>Ingresar</span>
                </>
              )}
            </button>
          </form>

          {/* Selector de cuentas de prueba (solo visible si el backend habilita modo demo) */}
          <DemoAccountsSelector
            onSelectAccount={handleQuickSelect}
            selectedEmail={email}
          />
        </div>
      </div>
    </section>
  );
};

export default LoginForm;
