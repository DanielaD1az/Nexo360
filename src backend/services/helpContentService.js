const mongoose = require('mongoose');
const HelpProcedure = require('../models/HelpProcedure');
const INSTITUTIONAL_MODULES_SEED = require('../data/institutionalModules.json');
const { escapeRegex, sanitizeString } = require('../utils/validationUtils');
const { sanitizeArticles, sanitizeBackendHtml, isSafeEditorialUrl } = require('../utils/htmlSanitizer');

let MASTER_SEED_DATA = null;
try {
  MASTER_SEED_DATA = require('../data/helpCenterMasterSeed.json');
} catch {
  MASTER_SEED_DATA = null;
}

function normalizeSteps(steps) {
  if (!Array.isArray(steps)) return [];
  return steps.map((step, idx) => {
    if (typeof step === 'string') {
      const colonIdx = step.indexOf(':');
      if (colonIdx > 0 && colonIdx < step.length - 1) {
        return {
          stepNumber: idx + 1,
          title: step.slice(0, colonIdx).trim(),
          instruction: step.slice(colonIdx + 1).trim(),
        };
      }
      return {
        stepNumber: idx + 1,
        title: `Paso ${idx + 1}`,
        instruction: step.trim(),
      };
    }
    if (typeof step === 'object' && step !== null) {
      return {
        stepNumber: Number(step.stepNumber) || (idx + 1),
        title: String(step.title || `Paso ${idx + 1}`).trim(),
        instruction: String(step.instruction || step.description || step.title || '').trim(),
      };
    }
    return {
      stepNumber: idx + 1,
      title: `Paso ${idx + 1}`,
      instruction: String(step),
    };
  });
}

function formatStepsToText(steps) {
  if (!Array.isArray(steps) || steps.length === 0) return '';
  return steps
    .map((s, idx) => {
      if (typeof s === 'string') return s.trim();
      if (typeof s === 'object' && s !== null) {
        if (s.title && s.instruction && s.title !== s.instruction) {
          return `${s.title}: ${s.instruction}`;
        }
        return s.instruction || s.title || `Paso ${idx + 1}`;
      }
      return String(s).trim();
    })
    .filter(Boolean)
    .join('\n');
}

const HC_BASE_ROOT = 'https://centroayuda.duoc.cl/hc/es-419';
const HC_BASE = `${HC_BASE_ROOT}/categories`;
const RETIRED_PROCEDURE_IDS = ['servicios-digitales-nuevos', 'cambio-carrera-sede-estudiantes'];

const CATEGORY_DEFINITIONS = [
  ['admision-matricula', 'Admisión y Matrícula', 'Descubre toda la información sobre las diversas opciones de admisión en Duoc UC, incluyendo el proceso de admisión para nuevos estudiantes, el ingreso para quienes provienen de otras instituciones, los cambios de carrera para estudiantes actuales o los procesos de reintegros y reincorporaciones a Duoc UC.', 'GraduationCap', '30141678666125-Admisi%C3%B3n-y-Matr%C3%ADcula'],
  ['orientacion-nuevos', 'Orientación Estudiantes Nuevos', 'Guía práctica para nuevos estudiantes: conoce cómo acceder a la plataforma, organizar tus horarios y entender los procesos fundamentales de inicio en el instituto, incluyendo opciones de retiro temprano.', 'Compass', '30142028615565-Orientaci%C3%B3n-Estudiantes-Nuevos'],
  ['vida-academica', 'Vida Académica', 'Recursos y orientación para cada paso de tu vida académica: una guía para organizar tus cursos, mantenerte al tanto de tus evaluaciones, y gestionar tu experiencia estudiantil de manera integral.', 'BookOpen', '30142067755277-Estudiantes'],
  ['beneficios-estudiantiles', 'Beneficios Estudiantiles', 'Conoce los beneficios que tienes a tu alcance como estudiante: opciones de financiamiento, becas, créditos, y programas de apoyo diseñados para acompañarte en tu camino académico.', 'HeartHandshake', '31889884698637-Beneficios-estudiantiles'],
  ['pagos-deudas', 'Pagos y Deudas', 'Toda la información sobre tus pagos académicos: conoce los plazos, métodos y opciones disponibles para matrícula, aranceles, y el manejo de deudas, incluyendo alternativas de repactación y beneficios aplicables.', 'CreditCard', '31890014969229-Pagos-y-Deudas'],
  ['servicios-digitales', 'Servicios Digitales', 'Aquí encontrarás ayuda e información de tus accesos, plataformas, cuentas, software, recursos de ciberseguridad, y todas las herramientas digitales que usas a diario.', 'Laptop', '31265973977357-Servicios-Digitales'],
  ['titulados', 'Titulados', 'Accede a todo lo necesario para tu post-graduación: desde la obtención de tu diploma y certificado, hasta la participación en ceremonias y la gestión de tu cuenta de titulados para seguir conectado con Duoc UC.', 'Award', '30142093504141-Titulados'],
  ['convivencia-inclusion', 'Convivencia, Inclusión y Equidad de Género', 'Guía de apoyo en situaciones de violencia y discriminación: descubre los pasos para realizar una denuncia por acoso o violencia, entiende las causales de denuncia que respaldan tu caso, y conoce los recursos y medios de apoyo disponibles para quienes enfrentan situaciones de vulnerabilidad o discriminación.', 'ShieldAlert', '31890297128845-Convivencia-inclusi%C3%B3n-y-equidad-de-g%C3%A9nero'],
  ['sostenedor', 'Sostenedor', 'Aquí encontrarás toda la información que necesitas sobre las solicitudes o certificados que un sostenedor puede solicitar. Te explicamos de manera clara qué opciones están disponibles y cómo puedes gestionarlas fácilmente.', 'Users', '30142097446797-Sostenedor'],
];

const OFFICIAL_CATEGORY_METADATA = Object.fromEntries(
  CATEGORY_DEFINITIONS.map(([key, title, description, iconName, hcSlug]) => [
    key,
    { title, description, iconName, officialCategoryUrl: hcSlug ? `${HC_BASE}/${hcSlug}` : HC_BASE_ROOT },
  ])
);

const CANONICAL_CATEGORY_ORDER = CATEGORY_DEFINITIONS.map(([key]) => key);

/**
 * Servicio de Gestión Editorial de Contenidos y Trámites (Épica E-005)
 * Implementa el ciclo de vida editorial completo: borrador, publicación, archivo,
 * versionamiento inmutable, auditoría y recuperación de versiones históricas.
 */
class HelpContentService {
  constructor() {
    this._inMemoryProcedures = new Map();
    this._isInitialized = false;
    this._seedStatus = 'idle'; // 'idle' | 'partial_failure' | 'complete'
    this._publishedCache = new Map();
    // Modo memoria aislado permitido para suites de prueba sin instancia MongoDB (CI / node --test)
    // En entornos persistentes (producción / staging) o con HELP_CONTENT_STORAGE=mongodb es estrictamente falso.
    const isPersistentEnv = process.env.NODE_ENV === 'production' || process.env.HELP_CONTENT_STORAGE === 'mongodb';
    this._isIsolatedMemoryMode = !isPersistentEnv;
    this._simulatedDbDisconnected = false;
  }

  setIsolatedMemoryMode(enabled) {
    this._isIsolatedMemoryMode = Boolean(enabled);
  }

  isIsolatedMemoryMode() {
    return this._isIsolatedMemoryMode;
  }

  setSimulatedDbDisconnected(disconnected) {
    this._simulatedDbDisconnected = Boolean(disconnected);
    if (disconnected) {
      this.invalidateCache();
    }
  }

  isDatabaseConnected() {
    if (this._simulatedDbDisconnected) return false;
    return mongoose.connection.readyState === 1;
  }

  isDatabaseAvailable() {
    if (this._simulatedDbDisconnected) return false;
    if (this._isIsolatedMemoryMode) return true;
    return this.isDatabaseConnected();
  }

  invalidateCache() {
    this._publishedCache.clear();
  }

  /**
   * Sembrado e ingesta idempotente y enriquecida hacia MongoDB y memoria.
   * Si existen registros previos (semilla antigua), aplica enriquecimiento no destructivo
   * sin sobrescribir ediciones humanas, versiones, borradores ni estados archivados.
   */
  async ensureSeedProcedures() {
    const isDbReady = this.isDatabaseConnected();
    const seedSource = Array.isArray(MASTER_SEED_DATA) && MASTER_SEED_DATA.length > 0
      ? MASTER_SEED_DATA
      : INSTITUTIONAL_MODULES_SEED.flatMap((cat) =>
          (cat.submodules || []).map((sub) => ({
            procedureId: String(sub.id).toLowerCase().trim(),
            categoryKey: cat.categoryKey,
            categoryTitle: cat.categoryTitle,
            title: sub.title,
            description: sub.description,
            status: 'published',
            officialUrl: sub.directUrl || cat.portalUrl || '',
            destinationPortal: cat.portalUrl ? 'Portal Duoc UC' : 'Servicio Institucional',
            paedisTip: sub.paedisTip || '',
            requirements: [],
            documents: [],
            steps: Array.isArray(sub.steps) && sub.steps.length > 0
              ? normalizeSteps(sub.steps)
              : [{ stepNumber: 1, title: 'Acceso al servicio', instruction: `Ingresar a ${sub.title}.` }],
            rawInstructions: Array.isArray(sub.steps) && sub.steps.length > 0
              ? formatStepsToText(sub.steps)
              : `Ingresar a ${sub.title}.`,
            articles: [],
            faqs: cat.faqs || [],
            version: 1,
            publishedAt: new Date(),
            importedAt: new Date(),
          }))
        );

    if (!isDbReady && !this._isIsolatedMemoryMode) {
      this._isInitialized = false;
      this._seedStatus = 'partial_failure';
      return {
        success: false,
        count: 0,
        expectedCount: seedSource.length,
        error: 'DATABASE_UNAVAILABLE',
        failedProcedures: [],
      };
    }

    // Cuando se usa semilla maestra en MongoDB real con datos previos, limpiar retirados v1 publicados y alinear URLs/alias v1 sin tocar ediciones humanas
    if (
      isDbReady &&
      mongoose.connection?.db &&
      Array.isArray(MASTER_SEED_DATA) &&
      MASTER_SEED_DATA.length > 0
    ) {
      const seedById = new Map(MASTER_SEED_DATA.map((d) => [d.procedureId, d]));
      await HelpProcedure.deleteMany({
        procedureId: { $in: RETIRED_PROCEDURE_IDS },
        status: 'published',
        version: 1,
      });

      const currentV1Docs = await HelpProcedure.find(
        { procedureId: { $in: Array.from(seedById.keys()) }, version: 1 },
        { procedureId: 1, officialUrl: 1, helpCenterSectionUrl: 1, actionLabel: 1, aliases: 1 }
      ).lean();

      for (const existing of currentV1Docs) {
        const seedDoc = seedById.get(existing.procedureId);
        if (!seedDoc) continue;
        const updates = {};
        if (seedDoc.officialUrl && existing.officialUrl !== seedDoc.officialUrl) {
          updates.officialUrl = seedDoc.officialUrl;
        }
        if (seedDoc.helpCenterSectionUrl && existing.helpCenterSectionUrl !== seedDoc.helpCenterSectionUrl) {
          updates.helpCenterSectionUrl = seedDoc.helpCenterSectionUrl;
        }
        if (seedDoc.actionLabel && existing.actionLabel !== seedDoc.actionLabel) {
          updates.actionLabel = seedDoc.actionLabel;
        }
        const seedAliases = Array.isArray(seedDoc.aliases) ? seedDoc.aliases : [];
        const currAliases = Array.isArray(existing.aliases) ? existing.aliases : [];
        const mergedAliases = Array.from(new Set([...currAliases, ...seedAliases]));
        if (mergedAliases.length > currAliases.length) {
          updates.aliases = mergedAliases;
        }
        if (Object.keys(updates).length > 0) {
          await HelpProcedure.updateOne({ procedureId: { $eq: existing.procedureId } }, { $set: updates });
        }
      }
    }

    // Solo omitir si ya existe el catálogo completo sembrado y sin fallos previos;
    // si quedó una carga parcial previa o incompleta, insertar únicamente los faltantes sin sobrescribir ediciones existentes.
    if (isDbReady) {
      const existingCount = await HelpProcedure.countDocuments();
      if (this._seedStatus !== 'partial_failure' && existingCount >= seedSource.length) {
        this.invalidateCache();
        this._isInitialized = true;
        this._seedStatus = 'complete';
        return { success: true, count: existingCount, skippedExisting: true };
      }
    } else if (
      this._isIsolatedMemoryMode &&
      this._seedStatus !== 'partial_failure' &&
      this._inMemoryProcedures.size >= seedSource.length
    ) {
      this.invalidateCache();
      this._isInitialized = true;
      this._seedStatus = 'complete';
      return { success: true, count: this._inMemoryProcedures.size, skippedExisting: true };
    }

    const failedProcedures = [];
    for (const doc of seedSource) {
      const procedureId = doc.procedureId;
      if (isDbReady) {
        try {
          const existing = await HelpProcedure.findOne({ procedureId: { $eq: procedureId } });
          if (!existing) {
            await HelpProcedure.create(doc);
          }
        } catch (err) {
          failedProcedures.push({ procedureId, error: err.message });
          console.error(`[HelpContentService] Error inicializando procedimiento ${procedureId}:`, err.message);
        }
      } else if (this._isIsolatedMemoryMode) {
        try {
          if (!this._inMemoryProcedures.has(procedureId)) {
            this._inMemoryProcedures.set(procedureId, { ...doc });
          }
        } catch (memErr) {
          failedProcedures.push({ procedureId, error: memErr.message });
        }
      }
    }

    this.invalidateCache();
    const finalCount = isDbReady ? await HelpProcedure.countDocuments() : this._inMemoryProcedures.size;

    if (failedProcedures.length > 0 || finalCount < seedSource.length) {
      this._isInitialized = false;
      this._seedStatus = 'partial_failure';
      console.warn(
        `[HelpContentService] Inicialización parcial/incompleta: ${finalCount}/${seedSource.length} registros, ${failedProcedures.length} fallos en semillas.`
      );
      return {
        success: false,
        partial: true,
        count: finalCount,
        expectedCount: seedSource.length,
        failedProcedures,
      };
    }

    this._isInitialized = true;
    this._seedStatus = 'complete';
    return {
      success: true,
      count: finalCount,
    };
  }

  /**
   * Formatea un procedimiento individual para el contrato público del estudiante.
   * Garantiza la presencia de campos consumidos por ModuleModal, ModuleCard y DashboardPage
   * sin exponer datos de auditoría administrativa ni campos confidenciales.
   */
  formatPublicSubmodule(proc) {
    if (!proc || typeof proc !== 'object') return null;

    const steps = Array.isArray(proc.steps) ? proc.steps : [];
    const formattedSteps = steps.length > 0 ? formatStepsToText(steps) : '';
    const rawInstructions = typeof proc.rawInstructions === 'string' ? proc.rawInstructions.trim() : '';
    const instructions =
      formattedSteps ||
      rawInstructions ||
      'Ingresa con tu correo institucional al portal de Duoc UC y sigue los pasos indicados en la sección correspondiente.';

    const articles = Array.isArray(proc.articles)
      ? proc.articles
          .filter((art) => !art.isWithdrawn)
          .map((art) => ({
            id: String(art.id || ''),
            title: String(art.title || '').trim(),
            url: String(art.url || '').trim(),
            summary: String(art.summary || '').trim(),
            body: typeof art.body === 'string' ? art.body : '',
            isWithdrawn: false,
            externalLinks: Array.isArray(art.externalLinks)
              ? art.externalLinks.map((l) =>
                  typeof l === 'string'
                    ? { text: l.trim(), url: l.trim() }
                    : { text: String(l.text || l.url || '').trim(), url: String(l.url || '').trim() }
                )
              : [],
          }))
      : [];

    return {
      id: proc.procedureId,
      procedureId: proc.procedureId,
      title: proc.title,
      description: proc.description,
      instructions,
      rawInstructions,
      steps,
      link: proc.officialUrl || '',
      directUrl: proc.officialUrl || '',
      officialUrl: proc.officialUrl || '',
      helpCenterSectionUrl: proc.helpCenterSectionUrl || '',
      actionLabel: proc.actionLabel || 'Ir al portal del trámite',
      intentGoal: proc.intentGoal || '',
      intentTags: Array.isArray(proc.intentTags) ? proc.intentTags : [],
      paedisTip: proc.paedisTip || '',
      requirements: Array.isArray(proc.requirements) ? proc.requirements : [],
      documents: Array.isArray(proc.documents) ? proc.documents : [],
      estimatedDays: typeof proc.estimatedDays === 'number' ? proc.estimatedDays : null,
      articlesCount: articles.length,
      articles,
      faqs: Array.isArray(proc.faqs) ? proc.faqs : [],
      categoryKey: proc.categoryKey,
      categoryTitle: proc.categoryTitle,
      destinationPortal: proc.destinationPortal || 'Portal Institucional Duoc UC',
      version: proc.version || 1,
      lastReviewedAt: proc.lastReviewedAt || null,
    };
  }

  /**
   * Obtiene categorías y trámites publicados para el Centro de Ayuda del estudiante.
   * Agrupa los trámites publicados según la estructura requerida por el frontend.
   */
  async getPublishedCategories(searchTerm = '') {
    if (!this.isDatabaseAvailable()) {
      const err = new Error('Base de datos no disponible');
      err.status = 503;
      err.code = 'DATABASE_UNAVAILABLE';
      throw err;
    }

    if (!this._isInitialized) {
      await this.ensureSeedProcedures();
    }

    const rawSearch = typeof searchTerm === 'string' ? searchTerm.trim() : '';
    const safeSearchTerm = rawSearch.replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().slice(0, 60);
    const cacheKey = safeSearchTerm ? `search:${safeSearchTerm.toLowerCase()}` : 'all';

    if (this._publishedCache.has(cacheKey)) {
      return this._publishedCache.get(cacheKey);
    }

    let procedures = [];

    if (this.isDatabaseConnected()) {
      const query = { status: { $eq: 'published' } };
      if (safeSearchTerm) {
        const safeSearch = escapeRegex(safeSearchTerm, 60);
        if (safeSearch) {
          const rx = { $regex: safeSearch, $options: 'i' };
          query.$or = [
            { title: rx },
            { description: rx },
            { categoryTitle: rx },
            { requirements: rx },
            { rawInstructions: rx },
            { intentGoal: rx },
            { intentTags: rx },
            { aliases: rx },
            { 'articles.title': rx },
            { 'articles.summary': rx },
          ];
        }
      }
      procedures = await HelpProcedure.find(query).lean();
    } else if (this._isIsolatedMemoryMode) {
      procedures = Array.from(this._inMemoryProcedures.values()).filter(
        (p) => p.status === 'published'
      );
      if (safeSearchTerm) {
        const term = safeSearchTerm.toLowerCase().slice(0, 60);
        procedures = procedures.filter(
          (p) =>
            (p.title && p.title.toLowerCase().includes(term)) ||
            (p.description && p.description.toLowerCase().includes(term)) ||
            (p.categoryTitle && p.categoryTitle.toLowerCase().includes(term)) ||
            (p.rawInstructions && p.rawInstructions.toLowerCase().includes(term)) ||
            (p.intentGoal && p.intentGoal.toLowerCase().includes(term)) ||
            (Array.isArray(p.intentTags) && p.intentTags.some((t) => t.toLowerCase().includes(term))) ||
            (Array.isArray(p.aliases) && p.aliases.some((a) => a.toLowerCase().includes(term))) ||
            (Array.isArray(p.articles) &&
              p.articles.some(
                (art) =>
                  (art.title && art.title.toLowerCase().includes(term)) ||
                  (art.summary && art.summary.toLowerCase().includes(term))
              ))
        );
      }
    }

    // Agrupar trámites por categoryKey para compatibilidad canónica perfecta
    const categoriesMap = new Map();

    for (const proc of procedures) {
      if (proc.status !== 'published') continue;

      const catKey = proc.categoryKey;
      if (!categoriesMap.has(catKey)) {
        const meta = OFFICIAL_CATEGORY_METADATA[catKey] || {};
        const title = meta.title || proc.categoryTitle || catKey;
        const description =
          meta.description ||
          `Trámites, guías y orientación oficial sobre ${title} en Duoc UC Sede Alameda.`;
        const iconName = meta.iconName || proc.categoryIcon || 'BookOpen';
        const officialCategoryUrl = meta.officialCategoryUrl || '';

        categoriesMap.set(catKey, {
          id: catKey,
          categoryKey: catKey,
          title,
          categoryTitle: title,
          description,
          iconName,
          portalUrl: proc.officialUrl || '',
          officialCategoryUrl,
          submodules: [],
          faqs: Array.isArray(proc.faqs) ? proc.faqs : [],
        });
      }

      const catObj = categoriesMap.get(catKey);
      catObj.submodules.push(this.formatPublicSubmodule(proc));
    }

    // Calcular contadores y ordenar por orden canónico
    const categories = Array.from(categoriesMap.values()).map((cat) => {
      const articlesCount = cat.submodules.reduce((sum, s) => sum + (s.articlesCount || 0), 0);
      return {
        ...cat,
        sectionsCount: cat.submodules.length,
        articlesCount,
      };
    });

    categories.sort((a, b) => {
      const idxA = CANONICAL_CATEGORY_ORDER.indexOf(a.id);
      const idxB = CANONICAL_CATEGORY_ORDER.indexOf(b.id);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.title.localeCompare(b.title);
    });

    this._publishedCache.set(cacheKey, categories);
    return categories;
  }

  /**
   * Obtiene un trámite por su identificador único.
   */
  async getProcedureById(procedureId) {
    if (!this.isDatabaseAvailable()) {
      const err = new Error('Base de datos no disponible');
      err.status = 503;
      err.code = 'DATABASE_UNAVAILABLE';
      throw err;
    }

    if (!this._isInitialized) {
      await this.ensureSeedProcedures();
    }

    const cleanId = String(procedureId || '').toLowerCase().trim();
    if (!cleanId) return null;

    if (this.isDatabaseConnected()) {
      let found = await HelpProcedure.findOne({ procedureId: { $eq: cleanId } }).lean();
      if (!found) {
        found = await HelpProcedure.findOne({ aliases: { $in: [cleanId] } }).lean();
      }
      return found || null;
    }

    if (this._isIsolatedMemoryMode) {
      if (this._inMemoryProcedures.has(cleanId)) {
        return this._inMemoryProcedures.get(cleanId);
      }
      for (const proc of this._inMemoryProcedures.values()) {
        if (Array.isArray(proc.aliases) && proc.aliases.includes(cleanId)) {
          return proc;
        }
      }
    }

    return null;
  }

  /**
   * Obtiene todos los trámites para el panel administrativo editorial.
   */
  async getAllProceduresAdmin({ status, categoryKey, search } = {}) {
    if (!this.isDatabaseAvailable()) {
      const err = new Error('Base de datos no disponible');
      err.status = 503;
      err.code = 'DATABASE_UNAVAILABLE';
      throw err;
    }

    if (!this._isInitialized) {
      await this.ensureSeedProcedures();
    }

    if (this.isDatabaseConnected()) {
      const query = {};
      const safeStatus = typeof status === 'string' ? status.trim().toLowerCase() : '';
      if (safeStatus === 'draft') {
        query.status = { $eq: 'draft' };
      } else if (safeStatus === 'published') {
        query.status = { $eq: 'published' };
      } else if (safeStatus === 'archived') {
        query.status = { $eq: 'archived' };
      }

      if (typeof categoryKey === 'string') {
        const cleanCatKey = categoryKey.trim().toLowerCase();
        if (/^[a-z0-9_-]{1,60}$/.test(cleanCatKey)) {
          query.categoryKey = { $eq: cleanCatKey };
        }
      }

      if (typeof search === 'string' && search.trim()) {
        const cleanSearch = search.replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().slice(0, 60);
        if (cleanSearch) {
          const safeSearch = escapeRegex(cleanSearch, 60);
          if (safeSearch) {
            const rx = { $regex: safeSearch, $options: 'i' };
            query.$or = [
              { title: rx },
              { procedureId: rx },
              { description: rx },
            ];
          }
        }
      }

      const list = await HelpProcedure.find(query).sort({ updatedAt: -1 }).lean();
      return list;
    }

    if (this._isIsolatedMemoryMode) {
      let list = Array.from(this._inMemoryProcedures.values());
      if (status) list = list.filter((p) => p.status === status);
      if (categoryKey) list = list.filter((p) => p.categoryKey === categoryKey);
      if (search && typeof search === 'string' && search.trim()) {
        const s = search.toLowerCase().trim().slice(0, 60);
        list = list.filter(
          (p) =>
            (p.title && p.title.toLowerCase().includes(s)) ||
            (p.procedureId && p.procedureId.toLowerCase().includes(s))
        );
      }
      return list;
    }

    return [];
  }

  /**
   * Crea un nuevo trámite con versionamiento inicial.
   */
  async createProcedure(payload, actor) {
    if (!this.isDatabaseAvailable()) {
      const err = new Error('Base de datos no disponible para operaciones editoriales');
      err.status = 503;
      err.code = 'DATABASE_UNAVAILABLE';
      throw err;
    }

    const cleanId = String(payload.procedureId || '').toLowerCase().trim();

    if (!cleanId) {
      const err = new Error('El identificador del trámite (procedureId) es obligatorio.');
      err.status = 400;
      throw err;
    }

    const existing = await this.getProcedureById(cleanId);
    if (existing) {
      const err = new Error(`El trámite con identificador '${cleanId}' ya existe.`);
      err.status = 409;
      throw err;
    }

    const categoryTitle = payload.categoryTitle || payload.category || 'Orientación General';
    const categoryKey = String(
      payload.categoryKey ||
      (payload.category ? payload.category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : 'orientacion-general')
    ).toLowerCase().trim();

    const newDoc = {
      procedureId: cleanId,
      categoryKey,
      categoryTitle,
      categoryIcon: payload.categoryIcon || 'HelpCircle',
      title: payload.title,
      description: payload.description,
      status: payload.status || 'draft',
      purpose: payload.purpose || '',
      requirements: Array.isArray(payload.requirements) ? payload.requirements : [],
      documents: Array.isArray(payload.documents) ? payload.documents : [],
      steps: normalizeSteps(payload.steps),
      rawInstructions: (typeof payload.rawInstructions === 'string' && payload.rawInstructions.trim().length > 0)
        ? payload.rawInstructions.trim()
        : formatStepsToText(payload.steps),
      aliases: Array.isArray(payload.aliases) ? payload.aliases : [],
      officialUrl: (payload.officialUrl && isSafeEditorialUrl(payload.officialUrl)) ? String(payload.officialUrl).trim() : '',
      destinationPortal: payload.destinationPortal || 'Portal Institucional Duoc UC',
      paedisTip: payload.paedisTip || '',
      isInstitutionalService: Boolean(payload.isInstitutionalService),
      estimatedDays: (payload.estimatedDays !== undefined && payload.estimatedDays !== null && payload.estimatedDays !== '' && Number(payload.estimatedDays) >= 0)
        ? Number(payload.estimatedDays)
        : null,
      intentGoal: payload.intentGoal || '',
      intentTags: Array.isArray(payload.intentTags) ? payload.intentTags : [],
      actionLabel: payload.actionLabel || '',
      articles: sanitizeArticles(payload.articles),
      faqs: Array.isArray(payload.faqs) ? payload.faqs : [],
      keywords: Array.isArray(payload.keywords) ? payload.keywords : [],
      highlight: Boolean(payload.highlight),
      badge: payload.badge || '',
      version: 1,
      versionHistory: [],
      publishedAt: payload.status === 'published' ? new Date() : null,
      lastReviewedAt: new Date(),
      lastReviewedBy: {
        userId: actor?.id || actor?._id || 'unknown',
        email: actor?.email || 'admin@duocuc.cl',
        name: actor?.fullName || actor?.nombre || 'Editor Institucional',
      },
    };

    if (this.isDatabaseConnected()) {
      const created = await HelpProcedure.create(newDoc);
      this.invalidateCache();
      return created.toObject ? created.toObject() : created;
    }

    if (this._isIsolatedMemoryMode) {
      this._inMemoryProcedures.set(cleanId, newDoc);
      this.invalidateCache();
      return newDoc;
    }

    const err = new Error('No se pudo persistir el trámite en la base de datos');
    err.status = 503;
    err.code = 'DATABASE_UNAVAILABLE';
    throw err;
  }

  /**
   * Modifica un trámite existente, guardando instantánea en versionHistory e incrementando version.
   */
  async updateProcedure(procedureId, updatePayload = {}, actor) {
    if (!this.isDatabaseAvailable()) {
      const err = new Error('Base de datos no disponible para operaciones editoriales');
      err.status = 503;
      err.code = 'DATABASE_UNAVAILABLE';
      throw err;
    }

    const cleanId = String(procedureId || '').toLowerCase().trim();
    const current = await this.getProcedureById(cleanId);

    if (!current) {
      const err = new Error(`Trámite '${cleanId}' no encontrado.`);
      err.status = 404;
      throw err;
    }

    // Control de concurrencia optimista mediante versión esperada
    if (updatePayload.expectedVersion !== undefined && updatePayload.expectedVersion !== null) {
      const expected = Number(updatePayload.expectedVersion);
      const actual = Number(current.version || 1);
      if (expected !== actual) {
        const err = new Error(
          `Conflicto de concurrencia: el trámite '${cleanId}' fue modificado por otro editor (versión actual: v${actual}, esperada: v${expected}). Por favor refresca antes de guardar.`
        );
        err.status = 409;
        err.statusCode = 409;
        err.code = 'VERSION_CONFLICT';
        throw err;
      }
    }

    // Instantánea inmutable completa de TODOS los campos editoriales de la versión previa
    const snapshot = {
      version: current.version || 1,
      title: current.title,
      status: current.status,
      updatedByEmail: actor?.email || 'admin@duocuc.cl',
      updatedAt: new Date(),
      changeSummary: updatePayload.changeSummary || 'Modificación editorial de contenido',
      snapshotData: {
        categoryKey: current.categoryKey,
        categoryTitle: current.categoryTitle,
        categoryIcon: current.categoryIcon,
        title: current.title,
        description: current.description,
        purpose: current.purpose || '',
        requirements: Array.isArray(current.requirements) ? [...current.requirements] : [],
        documents: Array.isArray(current.documents) ? [...current.documents] : [],
        steps: Array.isArray(current.steps) ? JSON.parse(JSON.stringify(current.steps)) : [],
        rawInstructions: current.rawInstructions || '',
        aliases: Array.isArray(current.aliases) ? [...current.aliases] : [],
        officialUrl: current.officialUrl || '',
        destinationPortal: current.destinationPortal || '',
        paedisTip: current.paedisTip || '',
        isInstitutionalService: Boolean(current.isInstitutionalService),
        estimatedDays: current.estimatedDays,
        intentGoal: current.intentGoal || '',
        intentTags: Array.isArray(current.intentTags) ? [...current.intentTags] : [],
        actionLabel: current.actionLabel || '',
        articles: Array.isArray(current.articles) ? JSON.parse(JSON.stringify(current.articles)) : [],
        faqs: Array.isArray(current.faqs) ? JSON.parse(JSON.stringify(current.faqs)) : [],
        keywords: Array.isArray(current.keywords) ? [...current.keywords] : [],
        highlight: Boolean(current.highlight),
        badge: current.badge || '',
      },
    };

    const nextVersion = (current.version || 1) + 1;

    // Lista blanca explícita de campos editables (evita sobreescritura arbitraria de campos del sistema)
    const ALLOWED_EDITABLE_FIELDS = [
      'title',
      'description',
      'purpose',
      'categoryKey',
      'categoryTitle',
      'categoryIcon',
      'status',
      'requirements',
      'documents',
      'steps',
      'rawInstructions',
      'aliases',
      'officialUrl',
      'destinationPortal',
      'paedisTip',
      'isInstitutionalService',
      'estimatedDays',
      'intentGoal',
      'intentTags',
      'actionLabel',
      'articles',
      'faqs',
      'keywords',
      'highlight',
      'badge',
      'changeSummary',
    ];

    const normalizedPayload = {};
    for (const key of ALLOWED_EDITABLE_FIELDS) {
      if (updatePayload[key] !== undefined) {
        normalizedPayload[key] = updatePayload[key];
      }
    }

    if (normalizedPayload.officialUrl !== undefined) {
      normalizedPayload.officialUrl = isSafeEditorialUrl(normalizedPayload.officialUrl)
        ? String(normalizedPayload.officialUrl).trim()
        : '';
    }

    if (normalizedPayload.steps !== undefined) {
      normalizedPayload.steps = normalizeSteps(normalizedPayload.steps);
      // Conservar rawInstructions independiente si fue enviado explícitamente; derivar solo si está vacío
      if (!normalizedPayload.rawInstructions || !String(normalizedPayload.rawInstructions).trim()) {
        normalizedPayload.rawInstructions = formatStepsToText(normalizedPayload.steps);
      }
    }
    if (normalizedPayload.articles !== undefined) {
      normalizedPayload.articles = sanitizeArticles(normalizedPayload.articles);
    }
    if (normalizedPayload.estimatedDays !== undefined) {
      normalizedPayload.estimatedDays =
        (normalizedPayload.estimatedDays !== null && normalizedPayload.estimatedDays !== '' && Number(normalizedPayload.estimatedDays) >= 0)
          ? Number(normalizedPayload.estimatedDays)
          : null;
    }
    if (normalizedPayload.requirements !== undefined && !Array.isArray(normalizedPayload.requirements)) {
      normalizedPayload.requirements = [];
    }
    if (normalizedPayload.documents !== undefined && !Array.isArray(normalizedPayload.documents)) {
      normalizedPayload.documents = [];
    }
    if (normalizedPayload.faqs !== undefined && !Array.isArray(normalizedPayload.faqs)) {
      normalizedPayload.faqs = [];
    }
    if (normalizedPayload.aliases !== undefined && !Array.isArray(normalizedPayload.aliases)) {
      normalizedPayload.aliases = [];
    }
    if (normalizedPayload.intentTags !== undefined && !Array.isArray(normalizedPayload.intentTags)) {
      normalizedPayload.intentTags = [];
    }

    // Preservar categoría actual salvo acción explícita de traslado con clave canónica
    if (normalizedPayload.categoryKey) {
      const cleanCatKey = String(normalizedPayload.categoryKey).toLowerCase().trim();
      const meta = OFFICIAL_CATEGORY_METADATA[cleanCatKey] || {};
      normalizedPayload.categoryKey = cleanCatKey;
      if (!normalizedPayload.categoryTitle && meta.title) {
        normalizedPayload.categoryTitle = meta.title;
      }
      if (!normalizedPayload.categoryIcon && meta.iconName) {
        normalizedPayload.categoryIcon = meta.iconName;
      }
    } else {
      normalizedPayload.categoryKey = current.categoryKey;
      if (!normalizedPayload.categoryTitle) {
        normalizedPayload.categoryTitle = current.categoryTitle;
      }
    }

    const updatedFields = {
      ...normalizedPayload,
      version: nextVersion,
      lastReviewedAt: new Date(),
      lastReviewedBy: {
        userId: actor?.id || actor?._id || 'unknown',
        email: actor?.email || 'admin@duocuc.cl',
        name: actor?.fullName || actor?.nombre || 'Editor Institucional',
      },
    };

    if (normalizedPayload.status === 'published' && current.status !== 'published') {
      updatedFields.publishedAt = new Date();
    } else if (normalizedPayload.status === 'archived' && current.status !== 'archived') {
      updatedFields.archivedAt = new Date();
    }

    const filter = { procedureId: { $eq: cleanId } };
    if (updatePayload.expectedVersion !== undefined && updatePayload.expectedVersion !== null) {
      filter.version = Number(updatePayload.expectedVersion);
    }

    if (this.isDatabaseConnected()) {
      const updated = await HelpProcedure.findOneAndUpdate(
        filter,
        {
          $set: updatedFields,
          $push: { versionHistory: snapshot },
        },
        { returnDocument: 'after', runValidators: true }
      );
      if (!updated && updatePayload.expectedVersion !== undefined && updatePayload.expectedVersion !== null) {
        const err = new Error(
          `Conflicto de concurrencia: el trámite '${cleanId}' fue modificado concurrentemente (versión esperada: v${updatePayload.expectedVersion}). Por favor refresca antes de guardar.`
        );
        err.status = 409;
        err.statusCode = 409;
        err.code = 'VERSION_CONFLICT';
        throw err;
      }
      this.invalidateCache();
      return updated ? (updated.toObject ? updated.toObject() : updated) : null;
    }

    if (this._isIsolatedMemoryMode) {
      if (updatePayload.expectedVersion !== undefined && updatePayload.expectedVersion !== null) {
        if (Number(current.version || 1) !== Number(updatePayload.expectedVersion)) {
          const err = new Error(
            `Conflicto de concurrencia: el trámite '${cleanId}' fue modificado concurrentemente (versión esperada: v${updatePayload.expectedVersion}). Por favor refresca antes de guardar.`
          );
          err.status = 409;
          err.statusCode = 409;
          err.code = 'VERSION_CONFLICT';
          throw err;
        }
      }
      const merged = {
        ...current,
        ...updatedFields,
        versionHistory: [...(current.versionHistory || []), snapshot],
      };
      this._inMemoryProcedures.set(cleanId, merged);
      this.invalidateCache();
      return merged;
    }

    const err = new Error('No se pudo actualizar el trámite en la base de datos');
    err.status = 503;
    err.code = 'DATABASE_UNAVAILABLE';
    throw err;
  }

  /**
   * Cambia el estado del ciclo de vida editorial (draft -> published -> archived).
   */
  async setProcedureStatus(procedureId, nextStatus, actor) {
    if (!['draft', 'published', 'archived'].includes(nextStatus)) {
      const err = new Error(`Estado editorial no válido: ${nextStatus}`);
      err.status = 400;
      throw err;
    }
    return this.updateProcedure(
      procedureId,
      { status: nextStatus, changeSummary: `Cambio de estado editorial a ${nextStatus}` },
      actor
    );
  }

  /**
   * Revierte el trámite a una versión anterior registrada en versionHistory.
   */
  async rollbackProcedureVersion(procedureId, targetVersionNum, actor) {
    const current = await this.getProcedureById(procedureId);
    if (!current) {
      const err = new Error(`Trámite '${procedureId}' no encontrado.`);
      err.status = 404;
      throw err;
    }

    const targetVersion = Number(targetVersionNum);
    const historyItem = (current.versionHistory || []).find((h) => h.version === targetVersion);

    if (!historyItem || !historyItem.snapshotData) {
      const err = new Error(`No existe respaldo histórico de la versión ${targetVersion} para este trámite.`);
      err.status = 404;
      throw err;
    }

    const restoredData = {
      ...historyItem.snapshotData,
      title: historyItem.title || current.title,
      status: historyItem.status || current.status,
      changeSummary: `Reversión a la versión histórica v${targetVersion}`,
    };

    return this.updateProcedure(procedureId, restoredData, actor);
  }
}

const helpContentService = new HelpContentService();
module.exports = helpContentService;
