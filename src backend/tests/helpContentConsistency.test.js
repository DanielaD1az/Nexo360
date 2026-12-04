/**
 * SUITE DE PRUEBAS DE CONSISTENCIA EDITORIAL Y ELIMINACIÓN DE FALLBACKS INSEGUROS (FASE 5/9)
 * Archivo: backend/tests/helpContentConsistency.test.js
 *
 * Cobertura de los 15 escenarios de aceptación requeridos:
 * 1. Archivar el último trámite publicado de una categoría.
 * 2. Consultar la categoría vía API pública.
 * 3. Comprobar que el trámite archivado no reaparece.
 * 4. Reiniciar el servicio (nueva inicialización / recarga).
 * 5. Comprobar que sigue archivado tras el reinicio.
 * 6. Buscar por identificador un procedimiento archivado en endpoint público.
 * 7. Confirmar HTTP 404 en consulta pública de procedimiento archivado.
 * 8. Confirmar que sigue visible para un administrador autorizado en GET /api/modules/admin/all.
 * 9. Desconectar MongoDB (simulación o evento de desconexión).
 * 10. Comprobar que endpoints públicos y administrativos responden HTTP 503.
 * 11. Intentar una escritura con MongoDB desconectado.
 * 12. Comprobar que la escritura se rechaza (HTTP 503) sin fingir éxito en memoria.
 * 13. Restablecer la conexión a MongoDB.
 * 14. Comprobar que el contenido conserva sus estados originales.
 * 15. Repetir con resultados vacíos válidos: verificar HTTP 200 y arreglo vacío sin re-sembrar ni sustituir.
 */

const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../server');
const helpContentService = require('../services/helpContentService');
const authService = require('../services/authService');
const { createHttpCallMock, generateTestToken, JWT_SECRET } = require('./testHelper');

const ADMIN_USER = {
  id: 'admin_consistency_01',
  email: 'admin.consistency@duoc.cl',
  role: 'admin',
  permissions: ['manage_help_content', 'full_access'],
};

describe('Fase 5: Consistencia Editorial, Semántica de Resultados y Eliminación de Fallbacks', () => {
  const { getResponse } = createHttpCallMock(app);
  let adminToken;
  const TEST_PROCEDURE_ID = 'tramite-fase5-consistencia';

  before(async () => {
    authService.registerUser(ADMIN_USER);
    adminToken = generateTestToken(ADMIN_USER);
    await helpContentService.ensureSeedProcedures();
  });

  test('Escenario 1 & 2 & 3: Archivar trámite publicado y verificar exclusión inmediata en API pública', async () => {
    // Crear trámite publicado para una categoría específica
    await helpContentService.createProcedure(
      {
        procedureId: TEST_PROCEDURE_ID,
        title: 'Trámite Prueba Consistencia Fase 5',
        categoryKey: 'orientacion-nuevos',
        categoryTitle: 'Orientación Estudiantes Nuevos',
        status: 'published',
        description: 'Trámite de verificación de no reaparición tras archivo.',
      },
      ADMIN_USER
    );

    // 1. Archivar el trámite
    const resArchive = await getResponse(
      'PATCH',
      `/api/modules/admin/procedure/${TEST_PROCEDURE_ID}/status`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { status: 'archived' },
      }
    );
    assert.equal(resArchive.statusCode, 200);
    assert.equal(resArchive.payload.data.status, 'archived');

    // 2 & 3. Consultar la API pública y comprobar que no aparece
    const resPublic = await getResponse('GET', '/api/modules');
    assert.equal(resPublic.statusCode, 200);
    const publishedSubIds = resPublic.payload.data.flatMap((c) => (c.submodules || []).map((s) => s.id));
    assert.ok(
      !publishedSubIds.includes(TEST_PROCEDURE_ID),
      'El trámite archivado jamás debe aparecer en la respuesta pública de módulos'
    );
  });

  test('Escenario 4 & 5: Reiniciar / re-sembrar el servicio y comprobar que el trámite SIGUE archivado', async () => {
    // Simular reinicio / re-ejecución de sembrado idempotente
    helpContentService.invalidateCache();
    await helpContentService.ensureSeedProcedures();

    // Comprobar que en la base de datos o almacenamiento sigue archivado
    const proc = await helpContentService.getProcedureById(TEST_PROCEDURE_ID);
    assert.ok(proc, 'El trámite debe existir en el registro');
    assert.equal(
      proc.status,
      'archived',
      'El reinicio o re-sembrado no debe revertir el estado archivado a publicado'
    );

    // Comprobar que sigue ausente de la API pública
    const resPublic = await getResponse('GET', '/api/modules');
    assert.equal(resPublic.statusCode, 200);
    const publishedSubIds = resPublic.payload.data.flatMap((c) => (c.submodules || []).map((s) => s.id));
    assert.ok(!publishedSubIds.includes(TEST_PROCEDURE_ID));
  });

  test('Escenario 6 & 7: Buscar por identificador un procedimiento archivado en endpoint público devuelve HTTP 404', async () => {
    const res = await getResponse('GET', `/api/modules/${TEST_PROCEDURE_ID}`);
    assert.equal(res.statusCode, 404);
    assert.equal(res.payload.success, false);
    assert.equal(res.payload.code, 'PROCEDURE_NOT_PUBLISHED');
  });

  test('Escenario 8: Confirmar que el trámite archivado SIGUE visible para un administrador autorizado', async () => {
    const res = await getResponse('GET', '/api/modules/admin/all?status=archived', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.success, true);
    assert.ok(Array.isArray(res.payload.data));
    const found = res.payload.data.find((p) => p.procedureId === TEST_PROCEDURE_ID);
    assert.ok(found, 'El administrador debe ver el trámite archivado');
    assert.equal(found.status, 'archived');
  });

  test('Escenario 9 & 10: Desconectar base de datos y comprobar HTTP 503 en endpoints públicos y administrativos', async () => {
    // Simular desconexión de base de datos
    helpContentService.setSimulatedDbDisconnected(true);

    try {
      const resPublic = await getResponse('GET', '/api/modules');
      assert.equal(
        resPublic.statusCode,
        503,
        'Consulta pública debe retornar 503 cuando la base de datos no está disponible'
      );
      assert.equal(resPublic.payload.success, false);

      const resByKey = await getResponse('GET', `/api/modules/${TEST_PROCEDURE_ID}`);
      assert.equal(resByKey.statusCode, 503, 'Consulta por clave debe retornar 503 ante fallo de DB');

      const resAdmin = await getResponse('GET', '/api/modules/admin/all', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(resAdmin.statusCode, 503, 'Panel administrativo debe retornar 503 ante fallo de DB');
    } finally {
      helpContentService.setSimulatedDbDisconnected(false);
    }
  });

  test('Escenario 11 & 12: Intentar escritura con base de datos desconectada y comprobar rechazo (HTTP 503)', async () => {
    helpContentService.setSimulatedDbDisconnected(true);

    try {
      // POST creación
      const resCreate = await getResponse('POST', '/api/modules/admin/procedure', {
        headers: { Authorization: `Bearer ${adminToken}` },
        body: {
          procedureId: 'tramite-falla-db',
          title: 'Trámite Falla DB',
          categoryKey: 'vida-academica',
        },
      });
      assert.equal(
        resCreate.statusCode,
        503,
        'Escritura debe ser rechazada con 503 sin fingir persistencia en memoria'
      );
      assert.equal(resCreate.payload.success, false);

      // PUT actualización
      const resUpdate = await getResponse(
        'PUT',
        `/api/modules/admin/procedure/${TEST_PROCEDURE_ID}`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
          body: { title: 'Trámite Falla Update DB' },
        }
      );
      assert.equal(resUpdate.statusCode, 503);

      // PATCH estado
      const resStatus = await getResponse(
        'PATCH',
        `/api/modules/admin/procedure/${TEST_PROCEDURE_ID}/status`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
          body: { status: 'published' },
        }
      );
      assert.equal(resStatus.statusCode, 503);
    } finally {
      helpContentService.setSimulatedDbDisconnected(false);
    }
  });

  test('Escenario 13 & 14: Restablecer base de datos y comprobar que el contenido conserva sus estados', async () => {
    helpContentService.setSimulatedDbDisconnected(false);

    // Comprobar que el trámite archivado sigue archivado y no fue alterado por los intentos fallidos
    const proc = await helpContentService.getProcedureById(TEST_PROCEDURE_ID);
    assert.ok(proc);
    assert.equal(proc.status, 'archived');

    // Endpoint público sigue respondiendo normalmente
    const resPublic = await getResponse('GET', '/api/modules');
    assert.equal(resPublic.statusCode, 200);
    assert.equal(resPublic.payload.success, true);
  });

  test('Escenario 15: Búsqueda con cero resultados válidos retorna HTTP 200 con arreglo vacío sin re-sembrar ni sustituir', async () => {
    const res = await getResponse('GET', '/api/modules?q=termino_absolutamente_inexistente_xyz_12345');
    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.success, true);
    assert.equal(res.payload.count, 0);
    assert.equal(res.payload.totalCategories, 0);
    assert.equal(res.payload.totalSubmodules, 0);
    assert.equal(res.payload.totalArticles, 0);
    assert.deepEqual(
      res.payload.data,
      [],
      'Una búsqueda sin coincidencias debe retornar un arreglo vacío, jamás fallback estático'
    );

    // Consulta admin con filtro sin coincidencias
    const resAdmin = await getResponse('GET', '/api/modules/admin/all?categoryKey=categoria-inexistente-xyz', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(resAdmin.statusCode, 200);
    assert.equal(resAdmin.payload.count, 0);
    assert.deepEqual(resAdmin.payload.data, []);
  });
});
