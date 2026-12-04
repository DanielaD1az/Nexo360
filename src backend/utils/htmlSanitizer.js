/**
 * Utilidades de Sanitización HTML seguras para el backend de Nexo360 (Node.js).
 * Implementado con sanitize-html con lista blanca estricta, bloqueando scripts,
 * eventos on*, URIs javascript:/vbscript:/data:, estilos peligrosos e iframes,
 * asegurando rel="noopener noreferrer" y target="_blank" en hipervínculos.
 */

const sanitizeHtml = require('sanitize-html');

const SANITIZE_OPTIONS = {
  allowedTags: [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'blockquote', 'p', 'a', 'ul', 'ol', 'nl', 'li',
    'b', 'i', 'strong', 'em', 'strike', 'code', 'hr', 'br', 'div',
    'table', 'thead', 'caption', 'tbody', 'tr', 'th', 'td', 'pre', 'span', 'img',
  ],
  allowedAttributes: {
    a: ['href', 'name', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    '*': ['class', 'id'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', {
      target: '_blank',
      rel: 'noopener noreferrer',
    }),
  },
};

/**
 * Valida si una URL editorial utiliza un protocolo seguro o ruta relativa.
 * Descarta javascript:, data:, vbscript: o esquemas malformados.
 */
function isSafeEditorialUrl(url) {
  if (typeof url !== 'string') return false;
  const clean = url.trim();
  if (!clean) return false;
  if (clean.startsWith('/')) return true;
  try {
    const parsed = new URL(clean);
    return ['https:', 'http:', 'mailto:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

/**
 * Sanitiza un fragmento HTML editorial en backend.
 * Conserva etiquetas legítimas (p, br, strong, em, h1-h6, ul, ol, li, a, img, table, etc.)
 * y neutraliza cualquier vector de ejecución XSS o inyección de código.
 *
 * @param {string} html - Código HTML a sanitizar
 * @returns {string} HTML sanitizado y seguro
 */
function sanitizeBackendHtml(html) {
  if (typeof html !== 'string') return '';
  if (!html.trim()) return '';

  return sanitizeHtml(html, SANITIZE_OPTIONS).trim();
}

/**
 * Sanitiza un arreglo de artículos editoriales.
 *
 * @param {Array} articles - Arreglo de artículos a normalizar
 * @returns {Array} Artículos con IDs preservados, texto limpio, estado isWithdrawn y HTML sanitizado
 */
function sanitizeArticles(articles) {
  if (!Array.isArray(articles)) return [];

  return articles.map((art, idx) => {
    if (!art || typeof art !== 'object') {
      return {
        id: `art-${Date.now()}-${idx}`,
        title: `Artículo ${idx + 1}`,
        summary: '',
        body: '',
        url: '',
        externalLinks: [],
        isWithdrawn: false,
      };
    }

    const safeId = String(art.id || `art-${Date.now()}-${idx}`).trim();
    const safeTitle = String(art.title || `Artículo ${idx + 1}`).trim();
    const safeSummary = typeof art.summary === 'string' ? art.summary.trim() : '';
    const safeUrl = isSafeEditorialUrl(art.url) ? String(art.url).trim() : '';
    const safeBody = sanitizeBackendHtml(art.body || '');

    const safeExternalLinks = Array.isArray(art.externalLinks)
      ? art.externalLinks
          .map((link) => {
            const rawUrl = typeof link === 'string'
              ? link.trim()
              : (link && typeof link === 'object' ? String(link.url || '').trim() : '');
            if (!isSafeEditorialUrl(rawUrl)) return null;
            const text = typeof link === 'string'
              ? rawUrl
              : String(link.text || link.title || rawUrl).trim();
            return {
              text: text || rawUrl,
              url: rawUrl,
            };
          })
          .filter(Boolean)
      : [];

    return {
      id: safeId,
      title: safeTitle,
      summary: safeSummary,
      url: safeUrl,
      body: safeBody,
      externalLinks: safeExternalLinks,
      isWithdrawn: Boolean(art.isWithdrawn),
    };
  });
}

module.exports = {
  sanitizeBackendHtml,
  sanitizeArticles,
  isSafeEditorialUrl,
};
