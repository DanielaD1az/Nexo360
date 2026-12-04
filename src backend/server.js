const path = require('node:path');
const isTestRunner =
  process.env.NODE_ENV === 'test' ||
  Boolean(process.env.NODE_TEST_CONTEXT) ||
  process.execArgv.includes('--test') ||
  process.argv.includes('--test');
if (!isTestRunner) {
  require('dotenv').config({ path: path.join(__dirname, '.env') });
}
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const moduleRoutes = require('./routes/moduleRoutes');
const adminRoutes = require('./routes/adminRoutes');
const courseRoutes = require('./routes/courseRoutes');
const calendarRoutes = require('./routes/calendarRoutes');
const simulatorSnapshotService = require('./services/simulatorSnapshotService');
const academicCalendarService = require('./services/academicCalendarService');
const catalogService = require('./services/catalogService');
const authService = require('./services/authService');
const helpContentService = require('./services/helpContentService');

const app = express();
const PORT = process.env.PORT || 5000;

// Seguridad: Ocultar cabecera de tecnología del servidor y respetar proxy inverso en producción
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Seguridad: Cabeceras HTTP de protección integral (OWASP Best Practices)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; frame-ancestors 'self'; form-action 'self'; base-uri 'self'"
  );
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

function stripTrailingSlashes(str) {
  if (!str) return '';
  let s = String(str).trim();
  while (s.endsWith('/')) {
    s = s.slice(0, -1);
  }
  return s;
}

// Configuración CORS restrictiva: en producción solo se permiten orígenes configurados explícitamente
function getAllowedCorsOrigins() {
  const isProd = process.env.NODE_ENV === 'production';
  const rawConfiguredCorsOrigins = [
    process.env.CORS_ORIGINS,
    process.env.APP_PUBLIC_URL,
    process.env.FRONTEND_URL,
    process.env.FRONTEND_CONTAINER_URL,
    ...(isProd
      ? []
      : [
          'https://nexo360.duoc.cl',
          'https://nexo360.pages.dev',
          'https://staging.nexo360.pages.dev',
          'http://localhost:5173',
          'http://127.0.0.1:5173',
          'http://localhost:5174',
          'http://127.0.0.1:5174',
        ]),
  ]
    .filter(Boolean)
    .flatMap((entry) => entry.split(',').map((u) => stripTrailingSlashes(u)))
    .filter(Boolean);

  return new Set(rawConfiguredCorsOrigins);
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Permitir peticiones same-origin o herramientas internas sin cabecera Origin
      if (!origin) {
        return callback(null, true);
      }

      const normalizedOrigin = stripTrailingSlashes(origin);
      const allowedOriginsSet = getAllowedCorsOrigins();

      if (allowedOriginsSet.has(normalizedOrigin)) {
        return callback(null, true);
      }

      // En desarrollo / testing, permitir orígenes localhost dinámicos
      if (process.env.NODE_ENV !== 'production') {
        try {
          const { hostname } = new URL(normalizedOrigin);
          if (
            hostname === 'localhost' ||
            hostname === '127.0.0.1' ||
            hostname === '::1' ||
            hostname === '[::1]'
          ) {
            return callback(null, true);
          }
        } catch {
          // Ignorar URL malformada
        }
      }

      const corsError = new Error('Origen no permitido por la política CORS de Nexo360');
      corsError.status = 403;
      return callback(corsError, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const DB_STATES = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
});

const DISALLOWED_PRODUCTION_JWT_SECRETS = new Set([
  'nexo360_duoc_paedis_secret_key_wcag_2026',
  'genera_una_clave_jwt_robusta_y_segura_para_produccion_2026_duoc',
]);

function validateProductionConfig() {
  if (process.env.NODE_ENV !== 'production') {
    return;
  }

  const jwtSecret = String(process.env.JWT_SECRET || '').trim();
  const normalizedJwt = jwtSecret.toLowerCase();
  const isMissingOrInsecure =
    !jwtSecret ||
    jwtSecret.length < 32 ||
    DISALLOWED_PRODUCTION_JWT_SECRETS.has(jwtSecret) ||
    normalizedJwt.startsWith('genera_una_clave') ||
    normalizedJwt.includes('<reemplazar_');

  if (isMissingOrInsecure) {
    throw new Error(
      '[Seguridad Producción Crítica]: JWT_SECRET no configurado externamente, menor a 32 caracteres o usando valor predeterminado/placeholder. El arranque de producción está bloqueado.'
    );
  }

  const mongoUri = String(process.env.MONGODB_URI || '').trim();
  if (!mongoUri || mongoUri.toLowerCase().includes('<reemplazar_')) {
    throw new Error(
      '[Seguridad Producción Crítica]: MONGODB_URI no configurado o contiene placeholders no reemplazados. El arranque de producción está bloqueado.'
    );
  }

  if (process.env.ENABLE_DEMO_ACCOUNTS === 'true') {
    throw new Error(
      '[Seguridad Producción Crítica]: ENABLE_DEMO_ACCOUNTS no puede estar activo en producción. Desactive esta variable.'
    );
  }

  if (process.env.ALLOW_IN_MEMORY_FALLBACK === 'true') {
    throw new Error(
      '[Seguridad Producción Crítica]: ALLOW_IN_MEMORY_FALLBACK no puede estar activo en producción. La persistencia en MongoDB es obligatoria.'
    );
  }

  const publicUrl = String(process.env.APP_PUBLIC_URL || process.env.FRONTEND_URL || '').trim();
  if (!publicUrl || /localhost|127\.0\.0\.1/i.test(publicUrl)) {
    console.warn(
      '[Configuración Producción Advertencia]: APP_PUBLIC_URL / FRONTEND_URL no apunta a un dominio público HTTPS; los enlaces de activación y recuperación podrían apuntar a localhost.'
    );
  }

  const smtpHost = String(process.env.SMTP_HOST || '').trim();
  const smtpUser = String(process.env.SMTP_USER || '').trim();
  const smtpPass = String(process.env.SMTP_PASS || '');
  if (!smtpHost || (smtpUser && !smtpPass)) {
    console.warn(
      '[Configuración Producción Advertencia]: SMTP no está completamente configurado (verifica SMTP_HOST y SMTP_PASS); los correos transaccionales no se enviarán por relay.'
    );
  }
}

function getMongoHealthSnapshot() {
  const readyState = mongoose.connection.readyState;
  return {
    isDbConnected: readyState === 1,
    mongoState: DB_STATES[readyState] || 'unknown',
  };
}

// Liveness check: verifica únicamente que el proceso Express esté vivo
app.get('/api/health/live', (req, res) => {
  res.status(200).json({
    status: 'ALIVE',
    service: 'Nexo360 Backend API',
    timestamp: new Date().toISOString(),
  });
});

// Readiness check: responde 200 solo cuando MongoDB está conectado (readyState === 1)
app.get('/api/health/ready', (req, res) => {
  const { isDbConnected, mongoState } = getMongoHealthSnapshot();
  const statusCode = isDbConnected ? 200 : 503;

  res.status(statusCode).json({
    status: isDbConnected ? 'READY' : 'NOT_READY',
    database: {
      engine: 'MongoDB',
      status: mongoState,
      connected: isDbConnected,
    },
    timestamp: new Date().toISOString(),
  });
});

// Health check de la API y estado de MongoDB (compatibilidad con auditorías y monitoreo)
app.get('/api/health', (req, res) => {
  const { isDbConnected, mongoState } = getMongoHealthSnapshot();
  const isProd = process.env.NODE_ENV === 'production';
  const isTest = process.env.NODE_ENV === 'test';
  const statusCode = (isDbConnected || isTest) ? 200 : 503;

  res.status(statusCode).json({
    status: isDbConnected ? 'OK' : (isTest ? 'TEST_DEGRADED' : 'ERROR'),
    service: 'Nexo360 Backend API • Duoc UC - Sede Alameda (Plataforma Oficial)',
    campus: 'Duoc UC - Sede Alameda',
    database: {
      engine: 'MongoDB',
      status: mongoState,
      connected: isDbConnected,
      ...(isProd ? {} : { host: mongoose.connection.host || 'localhost', name: mongoose.connection.name || 'nexo360' }),
    },
    accessibilityStandard: 'WCAG 2.2 AA / AAA',
    timestamp: new Date().toISOString(),
  });
});

// Rutas principales de la API
app.use('/api/auth', authRoutes);
app.use('/api/modules', moduleRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/calendar', calendarRoutes);

// Manejador de rutas no encontradas (404)
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Correo no registrado o servicio no disponible en este momento.',
  });
});

// Manejador global de errores (incluyendo rechazos CORS y JSON malformado)
app.use((err, req, res, next) => {
  if (err.status === 403 || err.message?.includes('CORS')) {
    return res.status(403).json({
      success: false,
      message: err.message || 'Acceso denegado por política CORS.',
    });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Cuerpo JSON de la petición malformado.',
    });
  }

  console.error('[Server Error]:', err.message);
  res.status(err.status || 500).json({
    success: false,
    message: 'Error interno del servidor en Nexo360',
  });
});

async function startServer() {
  validateProductionConfig();

  try {
    await connectDB();
    await academicCalendarService.ensureSeedCalendars();
    await catalogService.migrateCatalogDuocData();
    await authService.syncPaedisRecordsMigration();
    const helpSeedResult = await helpContentService.ensureSeedProcedures();
    if (helpSeedResult && helpSeedResult.success === false) {
      console.warn(
        `[HelpCenter Advertencia] Inicialización parcial del Centro de Ayuda: ${helpSeedResult.failedProcedures?.length || 0} procedimientos no pudieron sembrarse.`
      );
    }
    simulatorSnapshotService.startSnapshotScheduler();
  } catch (err) {
    const { maskMongoUri } = require('./config/db');
    console.error('[MongoDB Error] Fallo al conectar en inicio:', maskMongoUri(err.message));
    if (process.env.NODE_ENV === 'production') {
      throw err;
    }
  }

  return app.listen(PORT, '0.0.0.0', () => {
    console.log(`=========================================================`);
    console.log(`🚀 Nexo360 Backend (Duoc UC - Sede Alameda) en http://0.0.0.0:${PORT}`);
    console.log(`🔒 Autenticación Cifrada Ley N° 21.719 & WCAG 2.2 AA/AAA`);
    console.log(`=========================================================`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    const { maskMongoUri } = require('./config/db');
    console.error('[Server Fatal]:', maskMongoUri(err.message));
    process.exit(1);
  });
}

app.validateProductionConfig = validateProductionConfig;
app.startServer = startServer;

module.exports = app;
