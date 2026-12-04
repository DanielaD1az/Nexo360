/**
 * PRUEBAS DE CONTRATO API CANÓNICO DEL CENTRO DE AYUDA (ÉPICA E-005)
 * Archivo: backend/tests/helpCenterApiContract.test.js
 *
 * Valida los 10 requerimientos del contrato REST canónico:
 * 1. Campos requeridos por tarjetas (ModuleCard) y modales (ModuleModal).
 * 2. Integridad de los 131 artículos oficiales con HTML y enlaces externos.
 * 3. Integridad de instrucciones estructuradas y texto plano para lectura clara.
 * 4. Integridad de enlaces oficiales (0 URLs vacías).
 * 5. Búsqueda intencional y semántica por parámetro ?q=texto.
 * 6. Filtrado estricto por publicación (exclusión de borradores y archivados).
 * 7. Consulta por identificador único (GET /api/modules/:key para trámite y categoría).
 * 8. Manejo de identificador inexistente o no publicado (HTTP 404).
 * 9. Exclusión de categorías sin trámites publicados.
 * 10. Ausencia total de información confidencial, clínica o de auditoría interna.
 */

const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../server');
const helpContentService = require('../services/helpContentService');
const HelpProcedure = require('../models/HelpProcedure');
const { createHttpCallMock } = require('./testHelper');

describe('Fase 3: Contrato Canónico de la API del Centro de Ayuda', () => {
  const { getResponse } = createHttpCallMock(app);

  before(async () => {
    await helpContentService.ensureSeedProcedures();
  });

  test('1. Campos requeridos por tarjetas y modales en GET /api/modules', async () => {
    const res = await getResponse('GET', '/api/modules');

    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.success, true);
    assert.ok(Array.isArray(res.payload.data), 'data debe ser un arreglo de categorías');
    assert.ok(res.payload.data.length >= 8, 'Deben existir al menos 8 categorías canónicas');

    for (const category of res.payload.data) {
      // Campos requeridos por ModuleCard.jsx
      assert.ok(category.id, 'La categoría debe tener id');
      assert.ok(category.categoryKey, 'La categoría debe tener categoryKey');
      assert.ok(category.title, 'La categoría debe tener title');
      assert.ok(category.description, `La categoría '${category.id}' debe tener description`);
      assert.ok(category.iconName, `La categoría '${category.id}' debe tener iconName`);
      assert.ok(Array.isArray(category.submodules), 'category.submodules debe ser arreglo');
      assert.equal(category.sectionsCount, category.submodules.length);
      assert.ok(typeof category.articlesCount === 'number');

      // Campos requeridos por ModuleModal.jsx en cada submódulo
      for (const sub of category.submodules) {
        assert.ok(sub.id, 'El submódulo debe tener id');
        assert.ok(sub.title, 'El submódulo debe tener title');
        assert.ok(sub.description, 'El submódulo debe tener description');
        assert.ok(typeof sub.instructions === 'string' && sub.instructions.length > 0, `Submódulo '${sub.id}' debe tener instructions`);
        assert.ok(Array.isArray(sub.steps), `Submódulo '${sub.id}' debe tener steps como arreglo`);
        assert.ok(sub.link !== undefined, `Submódulo '${sub.id}' debe tener link`);
        assert.ok(sub.actionLabel, `Submódulo '${sub.id}' debe tener actionLabel`);
        assert.ok(Array.isArray(sub.requirements), `Submódulo '${sub.id}' debe tener requirements`);
        assert.ok(Array.isArray(sub.articles), `Submódulo '${sub.id}' debe tener articles`);
        assert.equal(sub.articlesCount, sub.articles.length);
      }
    }
  });

  test('2. Integridad de los 127 artículos oficiales con HTML y enlaces externos', async () => {
    const res = await getResponse('GET', '/api/modules');
    assert.equal(res.statusCode, 200);

    let totalArticles = 0;
    let totalExternalLinks = 0;

    for (const cat of res.payload.data) {
      for (const sub of cat.submodules) {
        for (const art of sub.articles) {
          totalArticles++;
          assert.ok(art.id, 'Artículo debe tener id');
          assert.ok(art.title, 'Artículo debe tener title');
          assert.ok(art.url, 'Artículo debe tener url');
          assert.ok(typeof art.summary === 'string', 'Artículo debe tener summary');
          assert.ok(typeof art.body === 'string' && art.body.length > 0, `Artículo '${art.id}' debe tener body HTML íntegro`);
          assert.ok(Array.isArray(art.externalLinks), 'Artículo debe tener externalLinks');

          for (const ext of art.externalLinks) {
            totalExternalLinks++;
            assert.ok(ext.url && ext.url.startsWith('http'), `Enlace externo de '${art.id}' debe tener URL válida`);
          }
        }
      }
    }

    assert.equal(totalArticles, 127, 'Deben presentarse exactamente los 127 artículos oficiales');
    assert.equal(totalExternalLinks, 165, 'Deben conservarse los 165 enlaces externos oficiales');
  });

  test('3. Integridad de instrucciones estructuradas y texto plano para lectura clara', async () => {
    const res = await getResponse('GET', '/api/modules');
    assert.equal(res.statusCode, 200);

    const vidaAcademica = res.payload.data.find((c) => c.id === 'vida-academica');
    assert.ok(vidaAcademica, 'Categoría vida-academica debe existir');

    const inscripcion = vidaAcademica.submodules.find((s) => s.id === 'inscripcion-asignaturas');
    assert.ok(inscripcion, 'Trámite inscripcion-asignaturas debe existir');
    assert.ok(inscripcion.instructions.includes('1.') || inscripcion.instructions.includes('Paso'), 'Debe contener pasos numerados');
    assert.ok(inscripcion.steps.length >= 1, 'Debe contener pasos estructurados en array');
  });

  test('4. Integridad de enlaces institucionales (0 URLs vacías)', async () => {
    const res = await getResponse('GET', '/api/modules');
    assert.equal(res.statusCode, 200);

    for (const cat of res.payload.data) {
      for (const sub of cat.submodules) {
        if (sub.link) {
          assert.ok(sub.link.startsWith('http'), `Enlace de '${sub.id}' debe ser HTTP/HTTPS`);
        }
        for (const art of sub.articles) {
          assert.ok(art.url && art.url.startsWith('http'), `URL de artículo '${art.id}' debe ser una URL válida`);
          assert.ok(art.url.includes('duoc.cl'), `URL de artículo '${art.id}' debe pertenecer al ecosistema Duoc UC`);
          for (const ext of art.externalLinks) {
            assert.ok(ext.url && ext.url.length > 5, 'Ningún enlace externo puede estar vacío');
          }
        }
      }
    }
  });

  test('5. Búsqueda intencional por parámetro ?q=texto', async () => {
    // Búsqueda de certificados
    const resCert = await getResponse('GET', '/api/modules?q=certificados');
    assert.equal(resCert.statusCode, 200);
    assert.ok(resCert.payload.data.length >= 1, 'Búsqueda por certificados debe retornar resultados');
    const hasCertSub = resCert.payload.data.some((c) =>
      c.submodules.some((s) => s.id.includes('certificado') || s.title.toLowerCase().includes('certificado'))
    );
    assert.ok(hasCertSub, 'Debe incluir submódulo relacionado con certificados');

    // Búsqueda sin coincidencias debe retornar 200 con data vacía
    const resEmpty = await getResponse('GET', '/api/modules?q=termino_inexistente_xyz_9999');
    assert.equal(resEmpty.statusCode, 200);
    assert.equal(resEmpty.payload.success, true);
    assert.equal(resEmpty.payload.count, 0);
    assert.deepEqual(resEmpty.payload.data, []);
  });

  test('6. Filtrado estricto por publicación: no exponer borradores ni archivados', async () => {
    // Crear trámite en borrador directamente
    await helpContentService.createProcedure(
      {
        procedureId: 'tramite-draft-contrato-test',
        title: 'Trámite Secreto en Borrador',
        categoryKey: 'vida-academica',
        categoryTitle: 'Vida Académica',
        description: 'Borrador confidencial no publicado',
        status: 'draft',
      },
      { email: 'admin@duoc.cl', name: 'Admin Test' }
    );

    // Crear trámite archivado
    await helpContentService.createProcedure(
      {
        procedureId: 'tramite-archived-contrato-test',
        title: 'Trámite Histórico Archivado',
        categoryKey: 'vida-academica',
        categoryTitle: 'Vida Académica',
        description: 'Trámite obsoleto archivado',
        status: 'draft',
      },
      { email: 'admin@duoc.cl', name: 'Admin Test' }
    );
    await helpContentService.setProcedureStatus(
      'tramite-archived-contrato-test',
      'archived',
      { email: 'admin@duoc.cl' }
    );

    // Consulta pública general
    const res = await getResponse('GET', '/api/modules');
    const allPublishedSubIds = res.payload.data.flatMap((c) => c.submodules.map((s) => s.id));

    assert.ok(!allPublishedSubIds.includes('tramite-draft-contrato-test'), 'Borrador NO debe aparecer en el listado público');
    assert.ok(!allPublishedSubIds.includes('tramite-archived-contrato-test'), 'Archivado NO debe aparecer en el listado público');

    // Búsqueda explícita tampoco debe revelarlos
    const resSearch = await getResponse('GET', '/api/modules?q=secreto');
    const searchSubIds = resSearch.payload.data.flatMap((c) => c.submodules.map((s) => s.id));
    assert.ok(!searchSubIds.includes('tramite-draft-contrato-test'), 'Búsqueda pública NO debe revelar borradores');
  });

  test('7. Consulta individual por identificador único (GET /api/modules/:key)', async () => {
    // Consulta de trámite publicado
    const resProc = await getResponse('GET', '/api/modules/inscripcion-asignaturas');
    assert.equal(resProc.statusCode, 200);
    assert.equal(resProc.payload.success, true);
    assert.equal(resProc.payload.type, 'procedure');
    assert.equal(resProc.payload.data.id, 'inscripcion-asignaturas');
    assert.ok(resProc.payload.data.instructions, 'Debe incluir instrucciones');
    assert.ok(Array.isArray(resProc.payload.data.steps), 'Debe incluir steps');
    assert.ok(Array.isArray(resProc.payload.data.articles), 'Debe incluir articles');

    // Consulta de categoría publicada
    const resCat = await getResponse('GET', '/api/modules/vida-academica');
    assert.equal(resCat.statusCode, 200);
    assert.equal(resCat.payload.success, true);
    assert.equal(resCat.payload.type, 'category');
    assert.equal(resCat.payload.data.id, 'vida-academica');
    assert.ok(Array.isArray(resCat.payload.data.submodules), 'Debe incluir sus submódulos');
  });

  test('8. Manejo de identificador inexistente o no publicado devuelve HTTP 404', async () => {
    // Clave que no existe
    const resNotFound = await getResponse('GET', '/api/modules/clave-totalmente-inexistente-12345');
    assert.equal(resNotFound.statusCode, 404);
    assert.equal(resNotFound.payload.success, false);
    assert.ok(resNotFound.payload.message.includes('No se encontró'));

    // Clave de trámite en borrador
    const resDraft = await getResponse('GET', '/api/modules/tramite-draft-contrato-test');
    assert.equal(resDraft.statusCode, 404);
    assert.equal(resDraft.payload.success, false);
    assert.ok(resDraft.payload.message.includes('no se encuentra publicado'));
  });

  test('9. Categorías sin elementos publicados son excluidas de la respuesta', async () => {
    const res = await getResponse('GET', '/api/modules');
    assert.equal(res.statusCode, 200);

    for (const cat of res.payload.data) {
      assert.ok(cat.submodules.length > 0, `Categoría '${cat.id}' no debe estar vacía`);
      assert.ok(cat.sectionsCount > 0);
    }
  });

  test('10. Ausencia total de información confidencial, notas clínicas o auditoría interna', async () => {
    const res = await getResponse('GET', '/api/modules');
    assert.equal(res.statusCode, 200);

    const payloadString = JSON.stringify(res.payload);

    assert.ok(!payloadString.includes('versionHistory'), 'versionHistory no debe ser expuesto');
    assert.ok(!payloadString.includes('lastReviewedBy'), 'lastReviewedBy no debe ser expuesto');
    assert.ok(!payloadString.includes('changeReason'), 'changeReason no debe ser expuesto');
    assert.ok(!payloadString.includes('notasConfidenciales'), 'notasConfidenciales no debe ser expuesto');
    assert.ok(!payloadString.includes('diagnosticoDeclarado'), 'diagnosticoDeclarado no debe ser expuesto');
    assert.ok(!payloadString.includes('admin.editor@duoc.cl'), 'Emails de editores no deben filtrarse');
  });
});
