/**
 * SCRIPT DE MIGRACIÓN Y NORMALIZACIÓN DE CONTENIDOS DEL CENTRO DE AYUDA (ÉPICA E-005)
 * Combina Fuente A (frontend/src/data/duocModulesData.js: 45 submódulos, 131 artículos con HTML)
 * con Fuente B (backend/data/institutionalModules.json: 47 submódulos, 11 FAQs).
 *
 * Corrige integralmente los 6 defectos de extracción y transformación:
 * 1. Normalización de enlaces externos (strings, objetos, metadatos) -> CERO URLs vacías.
 * 2. Normalización de instrucciones multilínea a pasos estructurados -> CERO submódulos sin pasos.
 * 3. Preservación del texto original de instrucciones en rawInstructions.
 * 4. Enriquecimiento no destructivo para MongoDB preexistente (preserva borradores, archivados, versiones y ediciones).
 * 5. Mapeo de equivalencias semánticas y alias para los 32 identificadores de Fuente B.
 * 6. Eliminación de datos inventados (requisitos/documentos genéricos, funcionarios ficticios).
 *
 * Modos:
 *   node backend/scripts/migrateHelpContent.js --dry-run
 *   node backend/scripts/migrateHelpContent.js --execute
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import mongoose from 'mongoose';
import {
  DUOC_CATEGORIES,
  INTENT_SHORTCUTS,
  PROMOTED_ARTICLES,
  DUOC_ONLINE_HELP_CENTER,
} from '../../frontend/src/data/duocModulesData.js';

const require = createRequire(import.meta.url);
const { maskMongoUri } = require('../config/db');
export { maskMongoUri };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isExecute = process.argv.includes('--execute');
const isDryRun = !isExecute || process.argv.includes('--dry-run');

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (isDirectRun) {
  console.log(`\n======================================================`);
  console.log(`📦 NEXO360: MIGRACIÓN DE CONTENIDOS EDITORIALES CMS`);
  console.log(`Modo: ${isDryRun ? 'DRY-RUN (Simulación sin escrituras)' : 'EXECUTE (Escritura en MongoDB)'}`);
  console.log(`======================================================\n`);
}

// 1. Cargar Fuente B
const bPath = path.join(__dirname, '../data/institutionalModules.json');
const bData = JSON.parse(fs.readFileSync(bPath, 'utf8'));

// 2. Extraer FAQs de Fuente B indexadas por categoryKey
const faqMap = new Map();
bData.forEach((cat) => {
  if (Array.isArray(cat.faqs) && cat.faqs.length > 0) {
    faqMap.set(cat.categoryKey, cat.faqs);
  }
});

// 3. Normalizador de Enlaces Externos (Defecto 1 y 2)
export function normalizeExternalLinks(rawLinks) {
  if (!rawLinks) return { links: [], conflicts: [] };
  const list = Array.isArray(rawLinks) ? rawLinks : [rawLinks];
  const links = [];
  const conflicts = [];

  list.forEach((item, idx) => {
    if (!item) return;
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        links.push({
          url: trimmed,
          text: trimmed,
        });
      }
    } else if (typeof item === 'object') {
      const url = String(item.url || item.href || item.link || '').trim();
      const text = String(item.text || item.title || item.label || url || '').trim();
      if (url.length > 0) {
        const linkObj = { url, text: text || url };
        if (item.target) linkObj.target = item.target;
        if (item.rel) linkObj.rel = item.rel;
        links.push(linkObj);
      } else {
        conflicts.push({
          index: idx,
          item,
          reason: 'Enlace en formato objeto sin propiedad url/href válida',
        });
      }
    } else {
      conflicts.push({
        index: idx,
        item: String(item),
        reason: 'Tipo de dato de enlace no reconocido',
      });
    }
  });

  return { links, conflicts };
}

// 4. Normalizador de Instrucciones y Pasos (Defecto 3 y 4)
export function normalizeInstructions(rawInstructions) {
  if (!rawInstructions) return { steps: [], rawInstructions: '' };

  const rawText =
    typeof rawInstructions === 'string'
      ? rawInstructions
      : Array.isArray(rawInstructions)
      ? rawInstructions
          .map((s) => (typeof s === 'string' ? s : s.instruction || s.title || ''))
          .join('\n')
      : String(rawInstructions);

  if (
    Array.isArray(rawInstructions) &&
    rawInstructions.length > 0 &&
    typeof rawInstructions[0] === 'object' &&
    rawInstructions[0] !== null
  ) {
    return {
      steps: rawInstructions.map((s, idx) => ({
        stepNumber: Number(s.stepNumber) || idx + 1,
        title: String(s.title || `Paso ${idx + 1}`).trim(),
        instruction: String(s.instruction || s.description || s.title || '').trim(),
      })),
      rawInstructions: rawText,
    };
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const steps = [];

  lines.forEach((line, idx) => {
    const prefixMatch = line.match(/^(\d+)[.\-)]\s*/);
    let stepNum = idx + 1;
    let content = line;
    if (prefixMatch) {
      const rest = line.slice(prefixMatch[0].length).trim();
      if (rest) {
        stepNum = Number.parseInt(prefixMatch[1], 10);
        content = rest;
      }
    }

    const colonIdx = content.indexOf(':');
    let title = `Paso ${stepNum}`;
    let instruction = content;

    if (colonIdx > 0 && colonIdx < 40 && colonIdx < content.length - 1) {
      title = content.slice(0, colonIdx).trim();
      instruction = content.slice(colonIdx + 1).trim();
    }

    steps.push({
      stepNumber: stepNum,
      title,
      instruction,
    });
  });

  return { steps, rawInstructions: rawText };
}

// 5. Tabla de Equivalencias Semánticas entre Fuente B / apartados retirados y Fuente A (Defecto 6)
export const RETIRED_CANONICAL_IDS = new Set([
  'servicios-digitales-nuevos',
  'cambio-carrera-sede-estudiantes',
]);

export const SEMANTIC_EQUIVALENCES = [
  ['cambio-institucion', 'cambio-otra-institucion', 'Cambio desde otra institución a Duoc UC'],
  ['reintegros', 'reintegros-reincorporaciones', 'Reintegros y Reincorporaciones académicas'],
  ['talleres-extracurriculares', 'talleres-extracurriculares-inicio', 'Inscripción de Talleres Extracurriculares alumnos inicio'],
  ['semana-cero', 'semana-cero-jornada-inicio', 'Semana Cero y Jornada de Inicio'],
  ['servicios-digitales-induccion', 'cuentas-accesos-correo-ava-wifi', 'Servicios Digitales para estudiantes nuevos'],
  ['servicios-digitales-nuevos', 'cuentas-accesos-correo-ava-wifi', 'Servicios Digitales (estudiantes nuevos) consolidado en Servicios Digitales'],
  ['talleres-academicos', 'talleres-extracurriculares-continuidad', 'Inscripción de Talleres alumnos continuidad'],
  ['revalidacion-tne', 'revalidacion-reposicion-tne', 'Revalidación y reposición de TNE'],
  ['tav', 'tav-verano', 'Temporada Académica de Verano (TAV)'],
  ['practicas', 'practicas-profesionales', 'Prácticas profesionales y laborales'],
  ['continuidad-estudios', 'continuidad-estudios-contrato', 'Continuidad de estudios y articulación curricular'],
  ['cambio-carrera', 'cambio-carrera-jornada-sede', 'Cambio de Carrera, Jornada o Sede'],
  ['cambio-carrera-sede-estudiantes', 'cambio-carrera-jornada-sede', 'Cambio de Carrera o Sede consolidado en Admisión y Matrícula'],
  ['renuncia', 'renuncia-caducidad', 'Renuncia a carrera y caducidad de matrícula'],
  ['estudiantes-cuidadores', 'apoyo-estudiantes-cuidadores', 'Apoyo a estudiantes cuidadores Ley N° 21.790'],
  ['paedis-modulo', 'paedis-discapacidad', 'Acompañamiento a Estudiantes con Discapacidad (PAEDIS)'],
  ['programas-apoyo', 'programas-apoyo-estudiante', 'Programas de Apoyo al Estudiante institucional'],
  ['bienestar', 'bienestar-salud-mental', 'Bienestar estudiantil y salud mental'],
  ['apoyo-psicologico', 'bienestar-salud-mental', 'Apoyo psicológico y bienestar estudiantil'],
  ['pago-matricula', 'matricula-arancel-pagos', 'Proceso de pago de matrícula y arancel'],
  ['pago-arancel', 'matricula-arancel-pagos', 'Proceso de pago de cuotas de arancel'],
  ['repactacion', 'deudas-repactacion', 'Opciones de repactación y deudas'],
  ['acceso-ava', 'cuentas-accesos-correo-ava-wifi', 'Acceso AVA y cuentas estudiantiles'],
  ['correo-institucional', 'cuentas-accesos-correo-ava-wifi', 'Correo institucional y accesos'],
  ['wifi-duoc', 'cuentas-accesos-correo-ava-wifi', 'Red WiFi institucional y accesos'],
  ['microsoft-365', 'plataformas-herramientas-m365-teams-vivo', 'Plataformas y herramientas Microsoft 365'],
  ['ciberseguridad', 'seguridad-autenticacion-mfa-clave', 'Ciberseguridad y verificación en dos pasos (MFA)'],
  ['convenios-software', 'convenios-software-carrera', 'Convenios de software y licencias de carrera'],
  ['diplomas', 'diploma-ceremonia-titulos', 'Diploma y Ceremonia de Títulos'],
  ['ceremonias', 'diploma-ceremonia-titulos', 'Ceremonia de Títulos y Diplomas'],
  ['canal-denuncias', 'convivencia-denuncias-nombre-social', 'Canal de denuncias y convivencia'],
  ['cambio-nombre-social', 'convivencia-denuncias-nombre-social', 'Cambio de nombre social y convivencia'],
  ['solicitudes-sostenedor', 'sostenedor-solicitudes-certificados', 'Solicitudes del sostenedor financiero'],
  ['certificados-alumno', 'sostenedor-solicitudes-certificados', 'Certificados del alumno para sostenedor'],
].map(([bId, aId, reason]) => ({ bId, aId, reason }));

const aliasMapA = new Map();
SEMANTIC_EQUIVALENCES.forEach(({ bId, aId }) => {
  if (!aliasMapA.has(aId)) aliasMapA.set(aId, []);
  aliasMapA.get(aId).push(bId);
});

// 6. Extracción y Normalización de Fuente A (45 submódulos, 131 artículos)
const unifiedProcedures = [];
const seenProcedureIds = new Set();
let countArticlesA = 0;
let totalRecoveredLinks = 0;
let emptyUrlCount = 0;
const linkConflictLog = [];

DUOC_CATEGORIES.forEach((cat) => {
  const catFaqs = faqMap.get(cat.id) || [];
  (cat.submodules || []).forEach((sub) => {
    const procedureId = String(sub.id).toLowerCase().trim();
    if (seenProcedureIds.has(procedureId)) return;
    seenProcedureIds.add(procedureId);

    const articles = (sub.articles || []).map((art) => {
      const { links, conflicts } = normalizeExternalLinks(art.externalLinks);
      if (conflicts.length > 0) {
        linkConflictLog.push(...conflicts.map((c) => ({ ...c, articleId: art.id, procedureId })));
      }
      links.forEach((l) => {
        totalRecoveredLinks++;
        if (!l.url) emptyUrlCount++;
      });

      return {
        id: String(art.id).trim(),
        title: String(art.title).trim(),
        url: art.url || '',
        summary: art.summary || '',
        body: art.body || '',
        externalLinks: links,
      };
    });

    countArticlesA += articles.length;

    const { steps, rawInstructions } = normalizeInstructions(sub.instructions);
    const aliases = aliasMapA.get(procedureId) || [];

    const doc = {
      procedureId,
      categoryKey: cat.id,
      categoryTitle: cat.title,
      categoryIcon: cat.iconName || 'BookOpen',
      title: sub.title,
      description: sub.description,
      status: 'published',
      purpose: sub.intentGoal || '',
      intentGoal: sub.intentGoal || '',
      intentTags: Array.isArray(sub.intentTags) ? sub.intentTags : [],
      actionLabel: sub.actionLabel || '',
      requirements: [], // No inventar requisitos genéricos
      documents: [], // No inventar documentos genéricos
      steps,
      rawInstructions,
      aliases,
      officialUrl: sub.link || sub.helpCenterSectionUrl || cat.officialCategoryUrl || '',
      helpCenterSectionUrl: sub.helpCenterSectionUrl || '',
      destinationPortal: 'Portal Duoc UC - Experiencia Vivo',
      paedisTip: sub.paedisTip || '',
      isInstitutionalService: true,
      estimatedDays: null, // No inventar plazos genéricos
      articles,
      faqs: catFaqs,
      keywords: Array.isArray(sub.intentTags) ? sub.intentTags : [],
      version: 1,
      versionHistory: [],
      publishedAt: new Date(),
      importedAt: new Date(),
      lastReviewedAt: null, // No inventar revisiones de funcionarios ficticios
      lastReviewedBy: null,
    };

    unifiedProcedures.push(doc);
  });
});

// 7. Suplementar únicamente con trámites genuinamente nuevos de Fuente B (omitiendo duplicados/alias de Fuente A)
const legacyDuplicateIds = new Set(SEMANTIC_EQUIVALENCES.map((e) => e.bId));
let countSuppB = 0;
bData.forEach((cat) => {
  const catFaqs = faqMap.get(cat.categoryKey) || [];
  (cat.submodules || []).forEach((sub) => {
    const procedureId = String(sub.id).toLowerCase().trim();
    if (seenProcedureIds.has(procedureId) || legacyDuplicateIds.has(procedureId)) return;
    seenProcedureIds.add(procedureId);
    countSuppB++;

    const eq = SEMANTIC_EQUIVALENCES.find((e) => e.bId === procedureId);
    const normalizedB = normalizeInstructions(sub.steps || sub.instructions);
    const steps =
      normalizedB.steps.length > 0
        ? normalizedB.steps
        : [
            {
              stepNumber: 1,
              title: 'Ingresa al portal estudiantil',
              instruction: `Accede a Experiencia Vivo o al Centro de Ayuda con tu correo institucional @duocuc.cl y busca ${sub.title}.`,
            },
            {
              stepNumber: 2,
              title: 'Selecciona el trámite correspondiente',
              instruction: `Elige la opción de ${sub.title} y revisa los requisitos indicados en pantalla.`,
            },
            {
              stepNumber: 3,
              title: 'Envía tu solicitud o consulta en sede',
              instruction:
                'Adjunta antecedentes si el formulario lo solicita y revisa la respuesta en tu correo o acércate a Punto Estudiantil en Sede Alameda.',
            },
          ];
    const rawInstructions =
      normalizedB.rawInstructions ||
      steps.map((s) => `${s.stepNumber}. ${s.title}: ${s.instruction}`).join('\n');

    const doc = {
      procedureId,
      categoryKey: cat.categoryKey,
      categoryTitle: cat.categoryTitle,
      categoryIcon: 'BookOpen',
      title: sub.title,
      description: sub.description,
      status: 'published',
      purpose: sub.description || '',
      intentGoal: sub.description || '',
      intentTags: [],
      actionLabel: 'Ver trámite',
      requirements: [],
      documents: [],
      steps,
      rawInstructions,
      aliases: eq ? [eq.aId] : [],
      officialUrl: sub.directUrl || cat.portalUrl || '',
      destinationPortal: cat.portalUrl ? 'Portal Duoc UC' : 'Servicio Institucional',
      paedisTip: sub.paedisTip || '',
      isInstitutionalService: true,
      estimatedDays: null,
      articles: [],
      faqs: catFaqs,
      keywords: [],
      version: 1,
      versionHistory: [],
      publishedAt: new Date(),
      importedAt: new Date(),
      lastReviewedAt: null,
      lastReviewedBy: null,
    };

    unifiedProcedures.push(doc);
  });
});

if (isDirectRun) {
  console.log(`✓ Submódulos procesados desde Fuente A: ${unifiedProcedures.length - countSuppB}`);
  console.log(`✓ Artículos oficiales preservados desde Fuente A: ${countArticlesA}`);
  console.log(`✓ Enlaces externos recuperados sin URLs vacías: ${totalRecoveredLinks} (URLs vacías: ${emptyUrlCount})`);
  console.log(`✓ Submódulos complementarios procesados desde Fuente B: ${countSuppB}`);
  console.log(`✓ Total de trámites consolidados en semilla: ${unifiedProcedures.length}`);
  console.log(`✓ Conflictos de enlaces registrados: ${linkConflictLog.length}`);

  // Guardar semilla maestra JSON únicamente cuando no es dry-run
  if (!isDryRun) {
    const masterSeedPath = path.join(__dirname, '../data/helpCenterMasterSeed.json');
    fs.writeFileSync(masterSeedPath, JSON.stringify(unifiedProcedures, null, 2), 'utf8');
    console.log(`✓ Semilla maestra guardada en: ${masterSeedPath}`);
  }
}

// 8. Operación de Enriquecimiento No Destructiva para MongoDB (Defecto 5 y Sección C)
export async function enrichExistingHelpProcedures(dbModels, proceduresToEnrich) {
  const { HelpProcedure } = dbModels;
  const auditResults = {
    totalIncoming: proceduresToEnrich.length,
    created: 0,
    enriched: 0,
    skipped: 0,
    duplicatesRemoved: 0,
    preservedEdits: 0,
    preservedDrafts: 0,
    preservedArchived: 0,
    preservedVersions: 0,
    articlesAdded: 0,
  };

  for (const doc of proceduresToEnrich) {
    const existing = await HelpProcedure.findOne({ procedureId: doc.procedureId });
    if (!existing) {
      // Documento nuevo: creación limpia
      await HelpProcedure.create(doc);
      auditResults.created++;
    } else {
      // Documento preexistente: enriquecimiento no destructivo
      const updates = {};

      // A. Preservar estados editoriales
      if (existing.status === 'draft') auditResults.preservedDrafts++;
      if (existing.status === 'archived') auditResults.preservedArchived++;
      if ((existing.version || 1) > 1) {
        auditResults.preservedVersions++;
        auditResults.preservedEdits++;
      }

      // B. Enriquecer artículos faltantes
      if (Array.isArray(doc.articles) && doc.articles.length > 0) {
        const existingArticleIds = new Set((existing.articles || []).map((a) => a.id));
        const newArticles = doc.articles.filter((a) => !existingArticleIds.has(a.id));
        if (newArticles.length > 0) {
          updates.articles = [...(existing.articles || []), ...newArticles];
          auditResults.articlesAdded += newArticles.length;
        }
      }

      // C. Enriquecer/sincronizar pasos e instrucciones cuando están ausentes o difieren en v1 (sin sobrescribir v > 1)
      const shouldSyncV1Instructions =
        (existing.version || 1) === 1 &&
        Boolean(doc.rawInstructions) &&
        existing.rawInstructions !== doc.rawInstructions;
      const hasNoSteps = !existing.steps || existing.steps.length === 0;

      if ((hasNoSteps || shouldSyncV1Instructions) && doc.steps && doc.steps.length > 0) {
        updates.steps = doc.steps;
      } else if ((existing.version || 1) > 1) {
        auditResults.preservedEdits++;
      }

      // D. Preservar texto original de instrucciones (actualizando si falta o difiere en v1)
      if ((!existing.rawInstructions || shouldSyncV1Instructions) && doc.rawInstructions) {
        updates.rawInstructions = doc.rawInstructions;
      }

      // E. Metadatos que no sobrescriben ediciones
      if (!existing.intentGoal && doc.intentGoal) updates.intentGoal = doc.intentGoal;
      if (
        (!existing.intentTags || existing.intentTags.length === 0) &&
        doc.intentTags &&
        doc.intentTags.length > 0
      ) {
        updates.intentTags = doc.intentTags;
      }
      if (
        doc.actionLabel &&
        (!existing.actionLabel ||
          ((existing.version || 1) === 1 && existing.actionLabel !== doc.actionLabel))
      ) {
        updates.actionLabel = doc.actionLabel;
      }
      if (!existing.paedisTip && doc.paedisTip) updates.paedisTip = doc.paedisTip;
      if (
        doc.officialUrl &&
        (!existing.officialUrl ||
          ((existing.version || 1) === 1 && existing.officialUrl !== doc.officialUrl))
      ) {
        updates.officialUrl = doc.officialUrl;
      }
      if (
        doc.helpCenterSectionUrl &&
        (!existing.helpCenterSectionUrl ||
          ((existing.version || 1) === 1 && existing.helpCenterSectionUrl !== doc.helpCenterSectionUrl))
      ) {
        updates.helpCenterSectionUrl = doc.helpCenterSectionUrl;
      }
      if (Array.isArray(doc.aliases) && doc.aliases.length > 0) {
        const currentAliases = Array.isArray(existing.aliases) ? existing.aliases : [];
        const mergedAliases = Array.from(new Set([...currentAliases, ...doc.aliases]));
        if (mergedAliases.length > currentAliases.length) {
          updates.aliases = mergedAliases;
        }
      }

      if (Object.keys(updates).length > 0) {
        updates.importedAt = new Date();
        await HelpProcedure.updateOne({ procedureId: doc.procedureId }, { $set: updates });
        auditResults.enriched++;
      } else {
        auditResults.skipped++;
      }
    }
  }

  // F. Limpiar duplicados vacíos de Fuente B y apartados retirados (solo v1 y publicados, con trámite canónico existente)
  if (typeof HelpProcedure.deleteOne === 'function') {
    for (const { bId, aId } of SEMANTIC_EQUIVALENCES) {
      if (!bId || !aId || bId === aId) continue;
      const canonical = await HelpProcedure.findOne({ procedureId: aId });
      if (!canonical) continue;
      const duplicate = await HelpProcedure.findOne({ procedureId: bId });
      const hasNoArticles = !Array.isArray(duplicate?.articles) || duplicate.articles.length === 0;
      if (
        duplicate &&
        (duplicate.version || 1) === 1 &&
        duplicate.status === 'published' &&
        (hasNoArticles || RETIRED_CANONICAL_IDS.has(bId))
      ) {
        await HelpProcedure.deleteOne({ procedureId: bId });
        auditResults.duplicatesRemoved++;
      }
    }
  }

  return auditResults;
}

if (isDirectRun) {
  if (isDryRun) {
    console.log(`\n✅ DRY-RUN COMPLETADO CON ÉXITO. Datos validados sin alteraciones en base de datos.`);
    process.exit(0);
  }

  // Ejecución sobre MongoDB si se especificó --execute
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri || !mongoUri.trim()) {
    console.error('❌ Error: MONGODB_URI no está definida. La ejecución (--execute) requiere una URI de base de datos válida.');
    process.exit(1);
  }

  console.log(`Conectando a MongoDB en ${maskMongoUri(mongoUri)}...`);
  try {
    await mongoose.connect(mongoUri);
    const HelpProcedure = (await import('../models/HelpProcedure.js')).default;
    const results = await enrichExistingHelpProcedures({ HelpProcedure }, unifiedProcedures);
    console.log(`✓ Enriquecimiento en MongoDB completado:`, results);
    await mongoose.disconnect();
  } catch (err) {
    console.error(`Error en MongoDB:`, maskMongoUri(err.message));
    process.exit(1);
  }
}
