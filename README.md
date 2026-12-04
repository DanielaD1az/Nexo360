# Nexo360

**Proyecto Capstone | Ingeniería en Informática**  
Duoc UC — Sede Alameda, 2026

---

## Nombre del proyecto

Nexo360: Plataforma web accesible de orientación y centralización de trámites y servicios digitales de Duoc UC.

## Descripción

Nexo360 es una plataforma web desarrollada para facilitar la experiencia académica digital de los estudiantes de Duoc UC, especialmente de quienes pertenecen al Programa de Acompañamiento a Estudiantes con Discapacidad (PAEDIS).

La solución centraliza información, guías, trámites y accesos a servicios digitales institucionales, incorporando herramientas de accesibilidad y simuladores formativos que buscan reducir las barreras de navegación, comprensión y acceso a la información, favoreciendo la autonomía estudiantil.

Además, cuenta con un panel administrativo que permite gestionar contenidos, usuarios, expedientes PAEDIS y procesos de acompañamiento estudiantil mediante el Sistema de Alerta Temprana (SAT).

## Tecnologías utilizadas

| Categoría | Tecnologías |
| --- | --- |
| Lenguajes de programación | JavaScript |
| Lenguajes web | HTML5 y CSS3 |
| Frontend | React 18, Vite 6, Tailwind CSS 3 y React Router |
| Backend | Node.js 22 y Express.js 4 |
| Base de datos | MongoDB 7 y Mongoose 9 |
| Autenticación y seguridad | JWT, bcryptjs, RBAC y CORS |
| Servicio de correo | SMTP con TLS/STARTTLS |
| Infraestructura | Docker, Docker Compose y Nginx |
| Control de versiones | Git y GitHub |
| Integración continua | GitHub Actions |
| Aseguramiento de calidad | Pruebas automatizadas, npm audit y SonarQube (configurado para análisis estático) |

## Instrucciones para ejecutar el proyecto localmente

### Requisitos previos

- Git.
- Node.js 22 LTS.
- npm.
- Docker Desktop o Docker Engine.
- Navegador web actualizado.

### 1. Clonar el repositorio

```bash
git clone https://github.com/DanielaD1az/Nexo360.git
cd Nexo360
```

### 2. Iniciar MongoDB

```bash
docker run -d --name nexo360-mongo-local -p 127.0.0.1:27017:27017 -v nexo360_mongo_local:/data/db mongo:7
```

### 3. Configurar y ejecutar el backend

```bash
cd "src backend"
npm ci
```

Crear un archivo `.env` utilizando como referencia el archivo `.env.example` y configurar las variables de entorno correspondientes.

```bash
npm run dev
```

### 4. Ejecutar el frontend

Desde una segunda terminal, ubicada en la raíz del proyecto:

```bash
cd "src frontend"
npm ci
npm run dev
```

### 5. Acceder a la plataforma

| Servicio | Dirección |
| --- | --- |
| Frontend | http://localhost:5173 |
| Backend | http://localhost:5000 |
| Healthcheck | http://localhost:5000/api/health/ready |
| MongoDB | mongodb://localhost:27017/nexo360 |

Los archivos de configuración de Docker se encuentran disponibles en la carpeta `máquinasVirtuales`.

Las credenciales de acceso para la evaluación serán proporcionadas por el equipo mediante un canal privado.

## Integrantes del equipo con sus roles

### Daniela Díaz Romero — Product Owner

- Gestión y planificación del proyecto.
- Ingeniería de requisitos.
- Definición y priorización del Product Backlog.
- Coordinación con usuarios y stakeholders.
- Diseño y documentación de la solución.
- Apoyo en arquitectura y desarrollo de software.

### Cristian Guzmán García — Software Developer

- Desarrollo frontend y backend.
- Diseño e implementación de la arquitectura de software.
- Gestión y modelamiento de datos.
- Análisis y procesamiento de información.
- Aseguramiento de calidad (QA).
- Configuración de infraestructura y despliegue.

## Metodología de trabajo del equipo

El proyecto se desarrolló mediante Scrum, adaptado a un equipo de dos integrantes y al contexto académico de Capstone.

El trabajo se organizó mediante un Product Backlog, desarrollo iterativo e incremental y sprints principalmente semanales, permitiendo incorporar funcionalidades de manera progresiva y adaptar el alcance frente a las necesidades de los usuarios y las restricciones institucionales.

Como parte de la metodología, se utilizaron los siguientes documentos:

- Product Vision.
- Product Backlog.
- Definition of Done.
- Documento de Diseño.

Git y GitHub fueron utilizados para el control de versiones, la colaboración y la trazabilidad del desarrollo.

## Arquitectura de la solución

Nexo360 utiliza una arquitectura cliente-servidor MERN (MongoDB, Express.js, React y Node.js), organizada en tres capas:

- **Capa de presentación:** desarrollada mediante React, Vite y Tailwind CSS. Gestiona las interfaces de usuario, la navegación, los simuladores y las herramientas de accesibilidad.
- **Capa de lógica de negocio:** implementada mediante Node.js y Express.js. Gestiona la API REST, la autenticación, la autorización y las reglas de negocio de la plataforma.
- **Capa de persistencia:** implementada mediante MongoDB y Mongoose. Gestiona el almacenamiento, la consulta y la actualización de la información.

La infraestructura contempla Docker Compose para la contenerización de los servicios, Nginx como servidor web y proxy inverso en producción, y SMTP para el envío de correos transaccionales.

```mermaid
flowchart TD
    U["Estudiantes, coordinadores y administradores"]
    R["Frontend: React + Vite + Tailwind CSS"]
    E["Backend: Node.js + Express.js"]
    M[("MongoDB + Mongoose")]
    S["Servidor SMTP"]

    U --> R
    R -->|"API REST / JSON / JWT"| E
    E -->|"Consultas y persistencia"| M
    E -->|"TLS / STARTTLS"| S
```

Las integraciones directas con servicios institucionales y el despliegue productivo definitivo están condicionados a las autorizaciones y configuraciones correspondientes de Duoc UC.
