const helpContentService = require('../services/helpContentService');

/**
 * CONTROLADOR DE MÓDULOS Y TRÁMITES INSTITUCIONALES (ÉPICA E-005)
 * Soporta navegación pública del Centro de Ayuda y gestión editorial administrativa.
 */

// 1. Obtiene categorías y trámites publicados (público)
exports.getModules = async (req, res) => {
  try {
    const rawQ = typeof req.query?.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    const categories = await helpContentService.getPublishedCategories(rawQ);

    const totalArticles = categories.reduce((sum, c) => sum + (c.articlesCount || 0), 0);
    const totalSubmodules = categories.reduce((sum, c) => sum + (c.submodules?.length || 0), 0);

    return res.status(200).json({
      success: true,
      count: categories.length,
      totalCategories: categories.length,
      totalSubmodules,
      totalArticles,
      data: categories,
    });
  } catch (error) {
    const status = error.status || 500;
    console.error('[ModuleController] Error obteniendo módulos:', error.message);
    return res.status(status).json({
      success: false,
      code: error.code || 'INTERNAL_ERROR',
      message: error.message || 'Error interno al consultar el catálogo del Centro de Ayuda',
    });
  }
};

// 2. Obtiene un módulo/trámite por clave (público)
exports.getModuleByKey = async (req, res) => {
  try {
    const { key } = req.params;
    const cleanKey = String(key || '').toLowerCase().trim();

    if (!cleanKey) {
      return res.status(400).json({
        success: false,
        message: 'La clave de consulta es obligatoria',
      });
    }

    // 1. Primero buscar trámite individual publicado
    const procedure = await helpContentService.getProcedureById(cleanKey);
    if (procedure) {
      if (procedure.status !== 'published') {
        return res.status(404).json({
          success: false,
          code: 'PROCEDURE_NOT_PUBLISHED',
          message: `El trámite '${key}' no se encuentra publicado`,
        });
      }
      return res.status(200).json({
        success: true,
        type: 'procedure',
        data: helpContentService.formatPublicSubmodule(procedure),
      });
    }

    // 2. Buscar como categoría agrupada publicada
    const categories = await helpContentService.getPublishedCategories();
    const category = categories.find((c) => c.categoryKey === cleanKey || c.id === cleanKey);

    if (category) {
      return res.status(200).json({
        success: true,
        type: 'category',
        data: category,
      });
    }

    return res.status(404).json({
      success: false,
      code: 'MODULE_NOT_FOUND',
      message: `No se encontró el módulo o trámite con clave '${key}'`,
    });
  } catch (error) {
    const status = error.status || 500;
    console.error('[ModuleController] Error obteniendo módulo por clave:', error.message);
    return res.status(status).json({
      success: false,
      code: error.code || 'INTERNAL_ERROR',
      message: error.message || 'Error interno al consultar el módulo solicitado',
    });
  }
};

// 3. Listado administrativo completo de trámites (borradores, publicados, archivados)
exports.getAllProceduresAdmin = async (req, res) => {
  try {
    const rawStatus = typeof req.query?.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    const rawCat = typeof req.query?.categoryKey === 'string' ? req.query.categoryKey.trim().toLowerCase() : '';
    const rawSearch = typeof req.query?.search === 'string' ? req.query.search.trim().slice(0, 60) : '';
    const list = await helpContentService.getAllProceduresAdmin({
      status: rawStatus,
      categoryKey: rawCat,
      search: rawSearch,
    });
    return res.status(200).json({
      success: true,
      count: list.length,
      data: list,
    });
  } catch (error) {
    const status = error.status || 500;
    console.error('[ModuleController] Error listando trámites admin:', error.message);
    return res.status(status).json({
      success: false,
      code: error.code || 'INTERNAL_ERROR',
      message: error.message || 'Error al listar trámites editoriales',
    });
  }
};

// 4. Crear nuevo trámite (administración editorial)
exports.createProcedure = async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.title || !body.procedureId) {
      return res.status(400).json({
        success: false,
        message: 'Título y código del trámite son obligatorios.',
      });
    }

    const created = await helpContentService.createProcedure(body, req.user);
    return res.status(201).json({
      success: true,
      message: 'Trámite editorial creado exitosamente.',
      data: created,
    });
  } catch (error) {
    console.error('[ModuleController] Error al crear trámite:', error);
    const status = error.statusCode || error.status || 500;
    return res.status(status).json({
      success: false,
      code: error.code,
      message: error.message || 'Error al crear trámite editorial',
    });
  }
};

// 5. Modificar trámite existente (incrementa versión y guarda historial)
exports.updateProcedure = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};

    const updated = await helpContentService.updateProcedure(id, body, req.user);
    return res.status(200).json({
      success: true,
      message: `Trámite '${id}' actualizado a versión ${updated.version}.`,
      data: updated,
    });
  } catch (error) {
    const status = error.statusCode || error.status || 500;
    return res.status(status).json({
      success: false,
      code: error.code,
      message: error.message || 'Error al actualizar trámite editorial',
    });
  }
};

// 6. Cambiar estado de publicación (draft, published, archived)
exports.updateProcedureStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!status) {
      return res.status(400).json({
        success: false,
        message: 'Estado de publicación requerido (draft, published, archived).',
      });
    }

    const updated = await helpContentService.setProcedureStatus(id, status, req.user);
    return res.status(200).json({
      success: true,
      message: `Estado del trámite '${id}' cambiado a '${status}'.`,
      data: updated,
    });
  } catch (error) {
    const status = error.statusCode || error.status || 500;
    return res.status(status).json({
      success: false,
      code: error.code,
      message: error.message || 'Error al actualizar estado editorial',
    });
  }
};

// 7. Reversión a versión anterior (rollback)
exports.rollbackProcedureVersion = async (req, res) => {
  try {
    const { id, version } = req.params;
    const restored = await helpContentService.rollbackProcedureVersion(id, version, req.user);
    return res.status(200).json({
      success: true,
      message: `Trámite '${id}' restaurado exitosamente desde la versión v${version}.`,
      data: restored,
    });
  } catch (error) {
    const status = error.statusCode || error.status || 500;
    return res.status(status).json({
      success: false,
      code: error.code,
      message: error.message || 'Error al restaurar versión del trámite',
    });
  }
};
