/**
 * Utilidades compartidas para adaptadores de integración (Sicol, Vivo Duoc, etc.)
 * Centraliza retry HTTP, normalización de URLs y validación de seguridad (OWASP ASVS / Sonar S5144).
 */

const RETRYABLE_HTTP_STATUSES = new Set([502, 503, 504]);

/**
 * Elimina barras inclinadas finales de una URL base.
 * @param {string} url
 * @returns {string}
 */
function stripTrailingSlashes(url = '') {
  let clean = String(url || '').trim();
  while (clean.endsWith('/')) {
    clean = clean.slice(0, -1);
  }
  return clean;
}

/**
 * Valida y sanitiza una URL para prevenir CSRF/SSRF (Sonar S5144).
 * @param {string} urlString
 * @param {string[]} allowedHostnames
 * @returns {URL}
 */
function validateSafeHttpUrl(urlString, allowedHostnames = []) {
  const parsed = new URL(urlString);
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    throw new Error(`[AdapterUtils] Protocolo no seguro: ${parsed.protocol}`);
  }

  // HTTPS obligatorio en producción para integraciones institucionales externas
  if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
    throw new Error(`[AdapterUtils] HTTPS obligatorio en producción para destinos externos: ${parsed.protocol}`);
  }

  const hostname = parsed.hostname.toLowerCase();

  // Prevención de SSRF contra redes privadas o metadatos de nube en producción (RFC 1918, RFC 3927 link-local, loopback)
  if (process.env.NODE_ENV === 'production') {
    const isLoopback = hostname === 'localhost' || hostname === '::1';
    let isPrivateOrLoopback = isLoopback;

    if (!isPrivateOrLoopback) {
      const octets = hostname.split('.').map((p) => Number.parseInt(p, 10));
      if (octets.length === 4 && octets.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
        const [a, b] = octets;
        isPrivateOrLoopback =
          a === 127 || // Loopback
          a === 10 || // Class A privada
          (a === 192 && b === 168) || // Class C privada
          (a === 169 && b === 254) || // Link-local / Metadatos nube (169.254.0.0/16)
          (a === 172 && b >= 16 && b <= 31); // Class B privada
      }
    }

    if (isPrivateOrLoopback) {
      throw new Error(`[AdapterUtils] Destino privado o loopback no permitido en producción: ${parsed.hostname}`);
    }
  }

  if (allowedHostnames && allowedHostnames.length > 0) {
    const isAllowed = allowedHostnames.some(
      (h) => hostname === h.toLowerCase() || hostname.endsWith(`.${h.toLowerCase()}`)
    );
    if (!isAllowed) {
      throw new Error(`[AdapterUtils] Host no autorizado: ${parsed.hostname}`);
    }
  }

  return parsed;
}

/**
 * Ejecuta peticiones fetch con reintento ante errores de pasarela (502, 503, 504).
 * @param {Function} fetchFn
 * @param {string|URL} url
 * @param {object} options
 * @param {number} timeoutMs
 * @param {string[]} [allowedHostnames]
 * @returns {Promise<Response>}
 */
async function fetchWithRetry(fetchFn, url, options = {}, timeoutMs = 8000, allowedHostnames = [], maxRetries = null) {
  let validatedUrl = validateSafeHttpUrl(typeof url === 'string' ? url : url.href, allowedHostnames);
  const initialOrigin = validatedUrl.origin;
  let targetHref = validatedUrl.href;
  const fn = fetchFn || fetch;
  let lastResponse = null;
  const MAX_REDIRECTS = 5;
  const retries = typeof maxRetries === 'number'
    ? maxRetries
    : (typeof options.maxRetries === 'number' ? options.maxRetries : 1);
  const totalAttempts = retries + 1;

  for (let attempt = 0; attempt < totalAttempts; attempt++) {
    let currentHref = targetHref;
    let redirectCount = 0;
    let currentOptions = {
      ...options,
      headers: { ...(options.headers || {}) },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    };

    let response = await fn(currentHref, currentOptions);
    lastResponse = response;

    // Seguir redirecciones HTTP respetando límite de saltos y seguridad de cabeceras
    while ([301, 302, 303, 307, 308].includes(response.status) && redirectCount < MAX_REDIRECTS) {
      redirectCount++;
      const location = response.headers?.get?.('location') || response.headers?.location;
      if (!location) {
        throw new Error('[AdapterUtils] Redirección sin encabezado Location.');
      }
      const nextUrl = new URL(location, currentHref);
      const validatedNext = validateSafeHttpUrl(nextUrl.href, allowedHostnames);

      // Despojar credenciales o bloquear si lleva cuerpo ante redirecciones cross-origin
      if (validatedNext.origin !== initialOrigin) {
        if (currentOptions.body) {
          throw new Error(
            `[AdapterUtils] Bloqueada redirección cross-origin insegura desde ${initialOrigin} hacia ${validatedNext.origin} con cuerpo.`
          );
        }
        if (currentOptions.headers) {
          const nextHeaders = { ...currentOptions.headers };
          delete nextHeaders.Authorization;
          delete nextHeaders.authorization;
          delete nextHeaders.Cookie;
          delete nextHeaders.cookie;
          currentOptions = {
            ...currentOptions,
            headers: nextHeaders,
          };
        }
      }

      currentHref = validatedNext.href;
      response = await fn(currentHref, currentOptions);
      lastResponse = response;
    }

    if (redirectCount >= MAX_REDIRECTS && [301, 302, 303, 307, 308].includes(response.status)) {
      throw new Error(`[AdapterUtils] Límite máximo de redirecciones (${MAX_REDIRECTS}) excedido.`);
    }

    if (response.ok || !RETRYABLE_HTTP_STATUSES.has(response.status) || attempt >= retries) {
      return response;
    }
  }
  return lastResponse;
}

module.exports = {
  RETRYABLE_HTTP_STATUSES,
  stripTrailingSlashes,
  validateSafeHttpUrl,
  fetchWithRetry,
};
