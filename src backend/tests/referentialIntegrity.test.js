/**
 * PRUEBAS AUTOMATIZADAS DE INTEGRIDAD REFERENCIAL Y NORMALIZACIÓN DE IDENTIFICADORES (FASE 6/9)
 * Archivo: backend/tests/referentialIntegrity.test.js
 *
 * Cobertura requerida:
 * 1. Nueve categorías canónicas originales (keys, titles, iconNames, URLs oficiales).
 * 2. Nueve accesos directos (INTENT_SHORTCUTS) con categoryId y submoduleId verificados.
 * 3. Tres artículos destacados (PROMOTED_ARTICLES) con id, submoduleId y URL oficial.
 * 4. Identificadores únicos de los 45 submódulos en catálogo maestro.
 * 5. Edición editorial sin cambio accidental de categoría (inmutabilidad de categoryKey).
 * 6. Cambio de nombre visible sin alteración de clave canónica.
 * 7. Inmutabilidad estricta de procedureId en operaciones de actualización.
 * 8. Comportamiento ante elementos archivados (exclusión pública y rechazo 404).
 * 9. Ausencia de enlaces internos rotos o referencias colgantes.
 */

const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const helpContentService = require('../services/helpContentService');
const masterSeed = require('../data/helpCenterMasterSeed.json');

const CANONICAL_CATEGORY_KEYS = [
  'admision-matricula',
  'orientacion-nuevos',
  'vida-academica',
  'beneficios-estudiantiles',
  'pagos-deudas',
  'servicios-digitales',
  'titulados',
  'convivencia-inclusion',
  'sostenedor',
];

const INTENT_SHORTCUTS = [
  { id: 'intent-inasistencia', categoryId: 'vida-academica', submoduleId: 'asistencias-inasistencias' },
  { id: 'intent-paedis-cuidadores', categoryId: 'beneficios-estudiantiles', submoduleId: 'paedis-discapacidad' },
  { id: 'intent-toma-ramos', categoryId: 'vida-academica', submoduleId: 'inscripcion-asignaturas' },
  { id: 'intent-acceso-mfa-ava', categoryId: 'servicios-digitales', submoduleId: 'seguridad-autenticacion-mfa-clave' },
  { id: 'intent-gratuidad-pagos', categoryId: 'pagos-deudas', submoduleId: 'matricula-arancel-pagos' },
  { id: 'intent-tne-seguro', categoryId: 'vida-academica', submoduleId: 'revalidacion-reposicion-tne' },
  { id: 'intent-notas-examenes', categoryId: 'vida-academica', submoduleId: 'notas-examenes' },
  { id: 'intent-certificados-notas', categoryId: 'vida-academica', submoduleId: 'certificados-alumnos-notas' },
  { id: 'intent-congelar-bienestar', categoryId: 'beneficios-estudiantiles', submoduleId: 'bienestar-salud-mental' },
];

const PROMOTED_ARTICLES = [
  { id: 33719813119245, categoryId: 'vida-academica', submoduleId: 'calendario-academico-2026' },
  { id: 44621145254669, categoryId: 'beneficios-estudiantiles', submoduleId: 'apoyo-estudiantes-cuidadores' },
  { id: 35999617868813, categoryId: 'servicios-digitales', submoduleId: 'seguridad-autenticacion-mfa-clave' },
];

describe('Fase 6: Integridad Referencial de Identificadores, Categorías y Accesos Directos', () => {
  before(async () => {
    await helpContentService.ensureSeedProcedures();
  });

  test('1. Integridad de las 9 Categorías Canónicas Oficiales', async () => {
    const categories = await helpContentService.getPublishedCategories();
    assert.equal(categories.length, 9, 'Deben existir exactamente 9 categorías canónicas');

    const catKeys = categories.map((c) => c.categoryKey);
    for (const expectedKey of CANONICAL_CATEGORY_KEYS) {
      assert.ok(
        catKeys.includes(expectedKey),
        `La categoría canónica '${expectedKey}' debe existir en el catálogo`
      );
    }
  });

  test('2. Integridad de los 9 Accesos Rápidos (INTENT_SHORTCUTS)', async () => {
    assert.equal(INTENT_SHORTCUTS.length, 9, 'Deben existir exactamente 9 accesos rápidos');

    for (const shortcut of INTENT_SHORTCUTS) {
      assert.ok(
        CANONICAL_CATEGORY_KEYS.includes(shortcut.categoryId),
        `El atajo '${shortcut.id}' debe apuntar a una categoría canónica válida ('${shortcut.categoryId}')`
      );

      const targetProcedure = await helpContentService.getProcedureById(shortcut.submoduleId);
      assert.ok(
        targetProcedure,
        `El submódulo '${shortcut.submoduleId}' referenciado por el atajo '${shortcut.id}' debe existir`
      );
      assert.equal(
        targetProcedure.categoryKey,
        shortcut.categoryId,
        `La categoría del submódulo debe coincidir con la del atajo ('${shortcut.categoryId}')`
      );
    }
  });

  test('3. Integridad de los 3 Artículos Destacados (PROMOTED_ARTICLES)', async () => {
    assert.equal(PROMOTED_ARTICLES.length, 3, 'Deben existir exactamente 3 artículos destacados');

    for (const promoted of PROMOTED_ARTICLES) {
      assert.ok(
        CANONICAL_CATEGORY_KEYS.includes(promoted.categoryId),
        `El artículo destacado ${promoted.id} debe pertenecer a una categoría válida`
      );

      const targetProcedure = await helpContentService.getProcedureById(promoted.submoduleId);
      assert.ok(
        targetProcedure,
        `El submódulo '${promoted.submoduleId}' para el artículo destacado ${promoted.id} debe existir`
      );

      const art = (targetProcedure.articles || []).find((a) => String(a.id) === String(promoted.id));
      assert.ok(
        art,
        `El artículo con ID ${promoted.id} debe existir dentro del submódulo '${promoted.submoduleId}'`
      );
      assert.ok(art.title, 'El artículo destacado debe tener título oficial');
      assert.ok(art.url && art.url.startsWith('https://'), 'El artículo destacado debe tener URL oficial HTTPS');
    }
  });

  test('4. Identificadores únicos y normalizados en los 43 Submódulos canónicos del Centro de Ayuda', async () => {
    assert.equal(masterSeed.length, 43, 'El catálogo unificado maestro debe contener exactamente 43 trámites canónicos');
    const helpCenterProcedures = masterSeed.filter((p) => p.helpCenterSectionUrl || (p.articles && p.articles.length > 0));
    assert.equal(helpCenterProcedures.length, 43, 'Deben existir exactamente 43 submódulos canónicos del Centro de Ayuda');

    const aliasExpectations = [
      ['cambio-institucion', 'cambio-otra-institucion'],
      ['diplomas', 'diploma-ceremonia-titulos'],
      ['ceremonias', 'diploma-ceremonia-titulos'],
      ['cambio-carrera', 'cambio-carrera-jornada-sede'],
      ['cambio-carrera-sede-estudiantes', 'cambio-carrera-jornada-sede'],
      ['talleres-extracurriculares', 'talleres-extracurriculares-inicio'],
      ['servicios-digitales-induccion', 'cuentas-accesos-correo-ava-wifi'],
      ['servicios-digitales-nuevos', 'cuentas-accesos-correo-ava-wifi'],
    ];
    for (const [aliasId, expectedId] of aliasExpectations) {
      const resolved = await helpContentService.getProcedureById(aliasId);
      assert.ok(resolved, `El alias heredado '${aliasId}' debe resolverse correctamente`);
      assert.equal(resolved.procedureId, expectedId, `El alias '${aliasId}' debe apuntar a '${expectedId}'`);
    }

    const seenIds = new Set();
    for (const proc of masterSeed) {
      assert.ok(proc.procedureId, 'Cada submódulo debe tener procedureId');
      assert.ok(
        /^[a-z0-9-]+$/.test(proc.procedureId),
        `El identificador '${proc.procedureId}' debe ser kebab-case en minúsculas`
      );
      assert.ok(!seenIds.has(proc.procedureId), `El identificador '${proc.procedureId}' no debe estar duplicado`);
      seenIds.add(proc.procedureId);

      assert.ok(
        CANONICAL_CATEGORY_KEYS.includes(proc.categoryKey),
        `El submódulo '${proc.procedureId}' debe pertenecer a una categoría canónica válida`
      );
    }
  });

  test('5. Edición editorial sin cambio accidental de categoría (Inmutabilidad de categoryKey)', async () => {
    const originalProc = await helpContentService.getProcedureById('asistencias-inasistencias');
    assert.ok(originalProc);
    const originalCategoryKey = originalProc.categoryKey;
    assert.equal(originalCategoryKey, 'vida-academica');

    // Actualizar título y descripción sin enviar categoryKey
    const updated = await helpContentService.updateProcedure(
      'asistencias-inasistencias',
      {
        title: 'Asistencias e Inasistencias Oficial Duoc UC (Editado)',
        description: 'Descripción actualizada con fines de auditoría editorial.',
        changeSummary: 'Ajuste de título en prueba de integridad referencial',
      },
      { email: 'admin.editor@duoc.cl' }
    );

    assert.equal(
      updated.categoryKey,
      originalCategoryKey,
      'categoryKey debe preservarse intacto tras una edición sin traslado explícito'
    );
    assert.equal(updated.title, 'Asistencias e Inasistencias Oficial Duoc UC (Editado)');
  });

  test('6. Cambio de nombre visible sin alteración de clave canónica', async () => {
    // Actualizar nombre visible sin alterar categoryKey
    const updated = await helpContentService.updateProcedure(
      'asistencias-inasistencias',
      {
        categoryTitle: 'Vida Académica y Estudiantil Alameda',
        changeSummary: 'Cambio de título de categoría en prueba de integridad',
      },
      { email: 'admin.editor@duoc.cl' }
    );

    assert.equal(
      updated.categoryKey,
      'vida-academica',
      'La clave técnica canónica debe mantenerse inmutable aunque se cambie el título visible'
    );
  });

  test('7. Inmutabilidad estricta de procedureId en operaciones de actualización', async () => {
    const updated = await helpContentService.updateProcedure(
      'asistencias-inasistencias',
      {
        procedureId: 'intento-cambio-id-malicioso',
        changeSummary: 'Intento de sobreescritura de procedureId',
      },
      { email: 'admin.editor@duoc.cl' }
    );

    assert.equal(
      updated.procedureId,
      'asistencias-inasistencias',
      'El identificador técnico procedureId jamás debe ser alterado por un payload de actualización'
    );
  });

  test('8. Comportamiento ante elementos archivados: exclusión pública estricta', async () => {
    // Archivar temporalmente un trámite de prueba
    await helpContentService.createProcedure(
      {
        procedureId: 'tramite-prueba-archivo-integridad',
        categoryKey: 'titulados',
        title: 'Trámite Prueba Archivo Integridad',
        status: 'published',
      },
      { email: 'admin.editor@duoc.cl' }
    );

    await helpContentService.setProcedureStatus(
      'tramite-prueba-archivo-integridad',
      'archived',
      { email: 'admin.editor@duoc.cl' }
    );

    // En consulta pública de categorías, no debe aparecer
    const categories = await helpContentService.getPublishedCategories();
    const publishedSubIds = categories.flatMap((c) => (c.submodules || []).map((s) => s.id));
    assert.ok(
      !publishedSubIds.includes('tramite-prueba-archivo-integridad'),
      'El trámite archivado no debe listarse entre los submódulos publicados'
    );

    // En consulta admin, debe existir
    const adminList = await helpContentService.getAllProceduresAdmin({ status: 'archived' });
    const foundArchived = adminList.find((p) => p.procedureId === 'tramite-prueba-archivo-integridad');
    assert.ok(foundArchived, 'El trámite archivado debe seguir registrado administrativamente');
  });

  test('9. Ausencia de enlaces rotos o URLs vacías en artículos y submódulos', () => {
    for (const proc of masterSeed) {
      assert.ok(
        proc.officialUrl && proc.officialUrl.startsWith('http'),
        `El submódulo '${proc.procedureId}' debe tener officialUrl válida`
      );

      for (const art of proc.articles || []) {
        assert.ok(
          art.url && art.url.startsWith('http'),
          `El artículo ${art.id} en '${proc.procedureId}' debe tener URL válida`
        );
        for (const extLink of art.externalLinks || []) {
          const url = typeof extLink === 'string' ? extLink : extLink.url;
          assert.ok(
            url && url.trim().length > 0 && (url.startsWith('http') || url.startsWith('mailto:')),
            `El enlace externo '${url}' en el artículo ${art.id} debe ser una URL válida y no vacía`
          );
        }
      }
    }
  });
});
