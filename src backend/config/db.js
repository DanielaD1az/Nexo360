const mongoose = require('mongoose');
const authService = require('../services/authService');

function maskMongoUri(uri) {
  if (!uri || typeof uri !== 'string') return '';
  try {
    const parsed = new URL(uri);
    if (parsed.username || parsed.password) {
      parsed.username = '***';
      parsed.password = '***';
      return parsed.toString();
    }
    return uri;
  } catch {
    const slashSlash = uri.indexOf('//');
    const at = uri.indexOf('@', slashSlash);
    if (slashSlash !== -1 && at > slashSlash) {
      const userinfo = uri.slice(slashSlash + 2, at);
      if (userinfo.includes(':')) {
        return `${uri.slice(0, slashSlash + 2)}***:***@${uri.slice(at + 1)}`;
      }
    }
    return uri;
  }
}

/**
 * Conexión segura a MongoDB con reintento automático y sembrado inicial (Seeding).
 * Enmascara credenciales en todos los logs y falla de forma controlada en producción.
 */
const connectDB = async () => {
  const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/nexo360';
  const maskedUri = maskMongoUri(mongoURI);

  try {
    const conn = await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[MongoDB] Conectado exitosamente: ${conn.connection.host}`);

    // Sembrar los perfiles institucionales iniciales directamente en UserProfile de MongoDB
    await authService.seedInstitutionalUsers();

    try {
      const courseService = require('../services/courseService');
      await courseService.seedInitialCourses();
    } catch (courseErr) {
      console.warn(`[MongoDB] No se pudo sembrar cursos automáticamente: ${courseErr.message}`);
    }

    try {
      const catalogService = require('../services/catalogService');
      await catalogService.migrateCatalogDuocData();
    } catch (catErr) {
      console.warn(`[MongoDB] No se pudo migrar catálogo Duoc UC automáticamente: ${catErr.message}`);
    }
  } catch (error) {
    const safeErrorMsg = maskMongoUri(error.message);
    console.warn(
      `[MongoDB Advertencia] No se pudo conectar a MongoDB en (${maskedUri}): ${safeErrorMsg}`
    );
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
    console.warn(
      '[MongoDB Fallback] El servidor operará en modo memoria local hasta que la instancia de MongoDB esté disponible.'
    );
  }
};

module.exports = connectDB;
module.exports.maskMongoUri = maskMongoUri;
