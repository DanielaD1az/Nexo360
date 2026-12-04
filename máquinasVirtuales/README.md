# Nexo360 • Duoc UC - Sede Alameda (PAEDIS)

Plataforma One-Stop-Shop institucional para **Duoc UC - Sede Alameda**, diseñada para estudiantes del **Programa de Acompañamiento a Estudiantes con Discapacidad (PAEDIS)**, coordinación de inclusión y gestión académica. Implementa accesibilidad universal bajo el estándar **WCAG 2.2 AA / AAA**, protección de datos personales conforme a la **Ley N° 21.719** y una arquitectura desacoplada basada en la pila MERN.

**Veredicto Técnico Global:** **`DEMO_READY`** (Plataforma técnicamente validada en entorno de demostración/pruebas con datos institucionales reales de la sede Alameda, pendiente de entrega de credenciales y autorizaciones corporativas de TI Duoc UC para despliegue en producción).

---

## 1. ARQUITECTURA Y STACK TECNOLÓGICO

Nexo360 opera mediante una arquitectura de tres capas orquestada en contenedores Docker:

```
[ Cliente Web / Móvil / PAEDIS ]
               │
               ▼  HTTPS :443 (TLS 1.3 / HSTS)
     ┌───────────────────┐
     │   Nginx Reverse   │ ◄── Contenedor no-root (USER nginx :8080 int)
     │  Proxy & Static   │     Rate-limiting, Compresión Gzip, Cabeceras OWASP
     └─────────┬─────────┘
               │  Red puente interna Docker (nexo360-net)
       ┌───────┴───────┐
       ▼               ▼
┌──────────────┐ ┌──────────────┐
│  Frontend    │ │  Backend API │ ◄── Node.js 22 LTS (USER node :5000 int)
│  (Static SPA)│ │  (Express 4) │     validateProductionConfig() fail-fast,
└──────────────┘ └───────┬──────┘     JWT HS256, RBAC estricto, sanitizador HTML
                         │ Red interna aislada (puerto 27017 privado)
                         ▼
               ┌──────────────────┐
               │    MongoDB 7     │ ◄── Autenticación --auth (WiredTiger 256MB)
               │  (Auth RBAC)     │     Volumen persistente: nexo360_mongodb_data
               └──────────────────┘
```

### Componentes Tecnológicos
- **Backend:** Node.js 22 LTS, Express 4 (`^4.21.2`), Mongoose 9 (`^9.12.2`), MongoDB 7 (driver `7.9.1`), `bcryptjs` (costo 10), `jsonwebtoken` (HS256 con revocación por `tokenVersion`), `node-xlsx`.
- **Frontend:** React 18 (`^18.3.1`), Vite 6 (`^6.1.0`), React Router 7 (`^7.18.5`), Tailwind CSS 3 (`^3.4.17`), Lucide React, DOMPurify.
- **Infraestructura:** Docker Compose v2, Nginx Alpine (proxy inverso no privilegiado), MongoDB 7 autenticado (`--auth`).
- **Seguridad:** Validación fail-fast en arranque (`validateProductionConfig()`), RBAC estricto, mitigación de inyección NoSQL y ReDoS, sanitización HTML fail-closed, rate limiting y CORS estricto.

---

## 2. INSTALACIÓN LOCAL, VARIABLES DE ENTORNO Y COMANDOS

### 2.1 Prerrequisitos
- Node.js `>= 20.19.0` (o Node.js 22 LTS).
- Docker Engine y Docker Compose v2 activos.

### 2.2 Puesta en Marcha Rápida (Docker Compose)
```bash
# 1. Clonar el repositorio
git clone https://github.com/CrissDavid484/Nexo360.git
cd Nexo360

# 2. Levantar la pila completa (MongoDB 7, Backend y Frontend)
docker compose up -d --build

# 3. Acceso local:
# - Frontend: http://localhost:5173
# - Backend API: http://localhost:5000
# - Healthcheck: http://localhost:5000/api/health/ready
```

### 2.3 Ejecución en Modo Desarrollo (Manual)
```bash
# Backend (Terminal 1)
cd backend
npm install
npm run start # O npm run dev (modo watch)

# Frontend (Terminal 2)
cd frontend
npm install
npm run dev
```

### 2.4 Variables de Entorno de Producción (`.env.prod`)
Copiar la plantilla `.env.prod.example` a `.env.prod` y configurar las claves requeridas:
- `NODE_ENV=production`: Activa verificaciones de seguridad fail-fast y exige HTTPS.
- `JWT_SECRET`: Mínimo 32 caracteres criptográficos aleatorios (ej. `openssl rand -base64 48`).
- `MONGODB_URI`: Cadena autenticada (`mongodb://nexo360_app:<pass>@mongodb:27017/nexo360?authSource=admin`), cuyas credenciales son enmascaradas en logs.
- `FRONTEND_URL` / `APP_PUBLIC_URL`: URL canónica institucional (ej. `https://nexo360.duoc.cl`).
- `CORS_ORIGINS`: Lista explícita de orígenes permitidos separados por coma (ej. `https://nexo360.duoc.cl,https://nexo360.pages.dev`), eliminando comodines abiertos en producción.
- `ENABLE_DEMO_ACCOUNTS=false` y `ALLOW_IN_MEMORY_FALLBACK=false`: Obligatorios en producción.
- `DUOC_API_MODE`: `disabled` o `live` según disponibilidad de credenciales OCI.

### 2.5 Comandos Principales
```bash
# Ejecutar las 35 suites de pruebas del backend (310 tests)
npm test --prefix backend

# Ejecutar pruebas con reporte de cobertura LCOV (81.64% líneas)
npm run test:coverage --prefix backend

# Ejecutar las 6 suites de pruebas del frontend
npm test --prefix frontend

# Compilar bundle estático de producción del frontend
npm run build --prefix frontend

# Migración y consolidación de trámites en MongoDB (idempotente)
node backend/scripts/migrateHelpContent.js --execute
```

---

## 3. CUMPLIMIENTO DE LAS 5 ÉPICAS ORIGINALES Y MÓDULOS COMPLEMENTARIOS

Nexo360 estructura su trazabilidad funcional en torno a las cinco épicas contractuales originales, ubicando por separado los módulos complementarios sin redefinir el alcance base:

| ID | Épica Original | Estado | Componentes Clave | Verificación Técnica |
|:---|:---|:---:|:---|:---|
| **E-001** | **Exploración y búsqueda de trámites y servicios** | **`VERIFIED`** | `DashboardPage.jsx`, `ModuleCard.jsx`, `dashboardSearchUtils.js` | 9 categorías institucionales activas, motor de búsqueda semántica con scoring, 9 accesos rápidos (`INTENT_SHORTCUTS`) y 3 artículos destacados (`PROMOTED_ARTICLES`) conectados dinámicamente a MongoDB. Procedimientos en borrador o archivados son excluidos de búsquedas públicas. |
| **E-002** | **Orientación guiada de trámites y servicios** | **`VERIFIED`** | `ModuleModal.jsx`, `htmlSanitizer.js`, `helpContentService.js` | Fichas técnicas paso a paso con requisitos, plazos, canales oficiales y 131 artículos con HTML sanitizado. 179 enlaces externos funcionales (0 enlaces con URL vacía) con atributos `target="_blank"` y `rel="noopener noreferrer"`. |
| **E-003** | **Experiencia y accesibilidad digital** | **`VERIFIED`** (Técnico) / **`PENDING`** (Campo) | `AccessibilityContext.jsx`, `ReadingGuideOverlay.jsx`, `LiveAnnouncer.jsx` | Contraste tipográfico ≥ 4.5:1, foco visual reforzado (`ring-4 ring-amber-400`), trampa de foco y cierre accesible con Escape en modales, capa de lectura para dislexia/TDAH (`z-[9999]`), y soporte de `prefers-reduced-motion`. Validación sensorial de campo pendiente con estudiantes PAEDIS. |
| **E-004** | **Acceso e integración con servicios institucionales** | **`VERIFIED`** (Formativo) / **`BLOCKED`** (Live) | `sicolAdapter.js`, `TomaRamosSimulator.jsx`, `BibliotecaView.jsx`, `entraIdAdapter.js` | Simuladores formativos operativos para Toma de Ramos (7.174 ofertas de Alameda 2026) y Biblioteca con señalética de no vinculación oficial. Adaptadores OIDC (Entra ID), Vivo Duoc OCI y SMTP implementados en código con política fail-closed, bloqueados en live por credenciales institucionales. |
| **E-005** | **Gestión y mantenimiento de contenidos (CMS)** | **`VERIFIED`** | `HelpProcedure.js`, `helpContentService.js`, `HelpContentManager.jsx` | Modelo editorial persistente en MongoDB con ciclo de vida `draft` -> `published` -> `archived`. Versionado inmutable con motivo de cambio obligatorio (`changeReason`), rollback a versiones históricas en un clic, bloqueo concurrente optimista (HTTP 409) y sanitización HTML fail-closed. |

### Módulos Complementarios
- **Autenticación y Seguridad (JWT):** `authService.js`, `authMiddleware.js`, `AuthContext.jsx` → Verificado con JWT HS256, `tokenVersion`, invalidación de sesiones y RBAC estricto.
- **Gestión de Cuentas (Ley N° 21.719):** `ActivateAccountPage.jsx`, `UserProfile.js` → Activación con token criptográfico único de 24h, consumo atómico en MongoDB y consentimiento informado auditable.
- **Gestión PAEDIS y Segregación Clínica:** `PaedisRecord.js`, `PaedisManagement.jsx` → Expedientes clínicos confidenciales segregados de `UserProfile`, ciclo de Ficha Docente de 7 estados y omisión de datos sensibles en serializadores públicos.
- **Simulador Formativo Toma de Ramos:** `TomaRamosSimulator.jsx`, `courseService.js` → Ejercicio pedagógico de inscripción con cálculo de topes horarios y 4 niveles de dificultad.
- **Sistema de Alerta Temprana (SAT):** `SatAttendanceSimulator.jsx`, `satAlertService.js` → Umbral normativo del 70%, distinción matemática entre proyección futura y corrección pasada, y persistencia con TTL de 7 días.
- **Dashboard Académico:** `AcademicDashboardSection.jsx`, `academicDataService.js` → Consulta de progreso y asistencia (operativo en modo mock; pendiente de credenciales en live).
- **Gestión Administrativa y Auditoría:** `adminController.js`, `ActivityLog.js` → CRUD de sedes, carreras, carga masiva Excel de ofertas y bitácora inmutable de acciones administrativas con IP y usuario.

---

## 4. ESTADO DE INTEGRACIONES Y CONTRATO DE API

### 4.1 Matriz de Integraciones Externas

| Sistema Externo | Tipo | Adaptador / Servicio | Modos | Estado Actual | Requisito para Activación en Producción |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **Experiencia Vivo Duoc** | REST OCI Ext | `vivoDuocAdapter.js` / `academicDataService.js` | disabled, mock, live | **`BLOCKED_EXTERNAL`** (live) / **`OPERATIVO`** (mock) | Secretos OCI institucionales y apertura de firewall para `https://api-oci-ext-prd.duoc.cl`. |
| **Microsoft Entra ID** | OIDC / OAuth2 PKCE | `entraIdAdapter.js` | disabled, live | **`BLOCKED_EXTERNAL`** (live) | Registro de Aplicación en Tenant Azure Duoc UC (`AZURE_ENTRA_*`). |
| **SICOL / Banner** | SAP WebDynpro | `sicolAdapter.js` / `TomaRamosSimulator.jsx` | unconfigured, simulated | **`SIMULATED_FORMATIVE`** | Convenio de API institucional; opera de forma formativa con catálogo oficial 2026. |
| **Springshare LibCal** | HTTP Portal | `BibliotecaView.jsx` / `bibliotecaAlamedaData.js` | simulated, official_links | **`SIMULATED_FORMATIVE`** | API Key v1.1 institucional; enlaces directos oficiales a LibCal verificados. |
| **Servidor SMTP** | SMTP TLS | `smtpAdapter.js` / `emailService.js` | local_preview, relay_smtp | **`BLOCKED_EXTERNAL`** (live) / **`OPERATIVO`** (local) | Host, puerto y credenciales del servidor relay SMTP de Duoc UC. |

### 4.2 Contrato Canónico de Endpoints del Centro de Ayuda y CMS

#### Endpoints Públicos (Estudiantes):
- `GET /api/modules`: Catálogo completo de las 9 categorías institucionales con trámites publicados y conteo dinámico (soporta búsqueda mediante query parameter `?q=...`).
- `GET /api/modules/:key`: Trámites y metadatos de una categoría específica o ficha técnica canónica de un trámite.

#### Endpoints Administrativos (CMS — Rol `admin` requerido):
- `GET /api/modules/admin/all`: Listado editorial completo incluyendo borradores y archivados.
- `POST /api/modules/admin/procedure`: Creación de trámite con requisitos, pasos y artículos sanitizados.
- `PUT /api/modules/admin/procedure/:id`: Edición con control de concurrencia (`expectedVersion` → HTTP 409) y versión histórica.
- `PATCH /api/modules/admin/procedure/:id/status`: Transición de estado (`draft` -> `published` -> `archived`).
- `POST /api/modules/admin/procedure/:id/rollback/:version`: Reversión atómica a un snapshot histórico previo.

---

## 5. RESUMEN DE CALIDAD, SEGURIDAD, ACCESIBILIDAD Y PRUEBAS

### 5.1 Métricas de Pruebas Automatizadas
- **Backend (Node.js Test Runner):** **310 / 310 pruebas aprobadas** (0 fallos) en 35 suites.
- **Cobertura Backend:** **81,64% de líneas**, **61,59% de ramas** y **82,94% de funciones** (`backend/coverage/lcov.info`).
- **Frontend:** **6 / 6 suites aprobadas** (35 pruebas unitarias y de componentes).
- **Compilación de Producción:** Exitosa en 11.85 s (`1682 módulos transformados`, 0 errores).
- **Auditoría de Dependencias:** **0 vulnerabilidades** en backend y frontend (`npm audit --omit=dev`).
- **SonarQube Quality Gate:** Integrado en el pipeline de CI (`.github/workflows/ci.yml`). Su ejecución automatizada en GitHub Actions depende de la configuración del secreto `SONAR_TOKEN` en el repositorio (en análisis local: 0 bugs, 0 vulnerabilidades, 0 code smells, 0 hotspots, 0.4% duplicación).

### 5.2 Integridad de Contenidos y Preparación de Migración
El proceso de migración de contenidos está completamente implementado y verificado mediante el script `backend/scripts/migrateHelpContent.js`. Para la puesta en marcha en la base de datos institucional en producción, el script se encuentra listo para su ejecución con `node backend/scripts/migrateHelpContent.js --execute`, garantizando:
- **77 procedimientos** (45 del catálogo institucional + 32 preexistentes).
- **131 artículos oficiales** con guías HTML preservadas.
- **179 enlaces externos válidos** (0 enlaces con URL vacía).
- **45 procedimientos** normalizados con instrucciones paso a paso estructuradas.
- **9 accesos directos** (`INTENT_SHORTCUTS`) y **3 artículos destacados** (`PROMOTED_ARTICLES`) funcionales.
- **Idempotencia verificada:** Segunda ejecución genera 0 duplicados y 77 enriquecimientos no destructivos sin alterar cambios humanos.

### 5.3 Seguridad, Clasificación del Sistema y Accesibilidad
- **Clasificación del Estado:** **`DEMO_READY`** — Plataforma completamente implementada, verificada y funcional en entornos locales y de demostración controlada, lista para la fase de traspaso e integración final en la infraestructura institucional de Duoc UC.
- **OWASP Top 10:** Prevención de inyección NoSQL (`escapeRegex`), mitigación ReDoS, cabeceras seguras (Helmet/OWASP), rate limiting, mitigación de SSRF con validación estricta de redirecciones y prevención de IDOR derivando identidad desde la sesión autenticada.
- **Sanitización Fail-Closed:** Lista blanca estricta de etiquetas y protocolos seguros (`backend/utils/htmlSanitizer.js` y `DOMPurify`), neutralización de scripts y atributos maliciosos, y forzado de `target="_blank"` y `rel="noopener noreferrer"`.
- **Accesibilidad WCAG 2.2 AA:** Controles técnicos implementados en código (contraste superior a 4.5:1, foco visual reforzado, modales con captura de foco y tecla Escape, soporte `prefers-reduced-motion` y capa de lectura para dislexia/TDAH), descritos como controles técnicos pendientes de validación formal externa con usuarios finales.
- **Protección de Datos Personales (Ley N° 21.719):** Controles técnicos de consentimiento informado, activación de cuenta no predecible y segregación de datos clínicos implementados en código, pendientes de validación jurídica institucional formal.

---

## 6. GUÍA DE DESPLIEGUE, DOCKER Y TRASPASO TÉCNICO

### 6.1 Topología y Contenedores de Producción
El archivo `docker-compose.prod.yml` orquesta los tres servicios productivos:
1. `frontend`: Imagen Nginx Alpine con usuario no-root (`USER nginx`), sirviendo la SPA estática en el puerto interno `8080` y haciendo proxy inverso de `/api/` hacia el backend.
2. `backend`: Imagen Node 22 Alpine con usuario no-root (`USER node`), validación fail-fast en arranque y healthcheck autenticado en el puerto `5000`.
3. `mongodb`: Imagen MongoDB 7 configurada en Replica Set (`--replSet rs0`) con autenticación `--auth` y clave interna `--keyFile /etc/mongo/mongo-keyfile` montada fuera del repositorio vía `${MONGO_KEYFILE_PATH}` (`chmod 400`, dueño UID `999`), usuario de aplicación `nexo360_app` (`readWrite`) creado por `backend/mongo-init.js`, caché WiredTiger limitado a 256 MB, `healthcheck` autenticado que valida `isWritablePrimary` y almacenamiento persistente en volumen `nexo360_mongodb_data`.

### 6.2 Estrategia de Respaldo y Restauración
- **Respaldo automatizado:**
  ```bash
  docker exec nexo360-mongodb mongodump \
    --username "$MONGO_INITDB_ROOT_USERNAME" \
    --password "$MONGO_INITDB_ROOT_PASSWORD" \
    --authenticationDatabase admin \
    --db nexo360 \
    --archive="/var/backups/nexo360_$(date +%Y%m%d).archive" --gzip
  ```
- **Restauración ante desastres:**
  ```bash
  docker exec -i nexo360-mongodb mongorestore \
    --username "$MONGO_INITDB_ROOT_USERNAME" \
    --password "$MONGO_INITDB_ROOT_PASSWORD" \
    --authenticationDatabase admin \
    --db nexo360 --drop \
    --archive --gzip < /var/backups/nexo360_OBJETIVO.archive
  ```

### 6.3 Traspaso Institucional a Duoc UC (5 Bloques)
1. **Bloque A — Software Restante:** Retiro de campos clínicos heredados `select: false` en `UserProfile.js` tras la migración definitiva en producción.
2. **Bloque B — Infraestructura:** Aprovisionamiento de host Linux con Docker Engine, certificado TLS/HTTPS institucional en reverse proxy externo y red privada aislada.
3. **Bloque C — Credenciales Institucionales:** Entrega por TI Duoc UC de secretos para Microsoft Entra ID (OIDC), Vivo Duoc OCI, servidor relay SMTP y token de SonarCloud.
4. **Bloque D — Validaciones Legales y Accesibilidad:** Aprobación formal del aviso de privacidad Ley N° 21.719, validación manual con lectores de pantalla (NVDA / VoiceOver) y prueba de campo con estudiantes PAEDIS.
5. **Bloque E — Puesta en Marcha:** Despliegue en ambiente Staging institucional con `docker-compose.prod.yml`, verificación de salud (`/api/health/ready`) y simulacro de recuperación ante desastres (< 15 minutos).
