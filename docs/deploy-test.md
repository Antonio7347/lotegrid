# Despliegue de la rama `test` (Docker Compose + Jenkins)

El pipeline de Jenkins sobre la rama `test` verifica el backend (JUnit 5 + MockMvc) y el frontend (ESLint + TypeScript estricto + Vite build), reconstruye las imágenes Docker y redespliega el stack completo (`db`, `backend`, `frontend`) conservando el volumen de PostgreSQL entre despliegues.

## Archivos clave

| Archivo | Propósito |
| --- | --- |
| `backend/Dockerfile` | Compila el JAR con Maven (Java 21) y lo ejecuta con usuario sin privilegios (`lotegrid`). |
| `frontend/Dockerfile` | Construye `dist/` con Node 22 y lo sirve con Nginx Alpine. |
| `frontend/nginx.conf` | SPA fallback, proxy dinámico hacia `backend:8080` para `/api/`, `/actuator/` y `/ws` (STOMP WebSockets) y caché inmutable en `/assets/`. |
| `docker-compose.yml` | Servicios `db` (PostgreSQL 16), `backend` y `frontend`; solo publica `FRONTEND_PORT` (por defecto `3000`). |
| `docker-compose.override.yml` | Solo se carga en desarrollo local (sin `-f`); expone PostgreSQL (`5432`) y backend (`8080`) en el host. |
| `backend/src/main/resources/application-prod.yml` | Configuración PostgreSQL + Flyway + secretos leídos por variables de entorno. |
| `Jenkinsfile` | Pipeline CI/CD exclusivo para la rama `test`. |

## Credencial en Jenkins

1. Copia `.env.example` a un archivo local `.env.deploy.local` y completa valores reales.
2. En Jenkins: **Manage Jenkins -> Credentials -> System -> Global credentials -> Add Credentials**:
   - Kind: **Secret file**
   - ID: `lotegrid-test-env`
   - File: sube tu archivo `.env` con las variables reales.

Variables obligatorias (sin valores por defecto en el repo; genera llaves con `openssl rand -base64 48`):
- `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`
- `JWT_SECRET` (mínimo 32 caracteres / Base64 256 bits)
- `VOUCHER_HMAC_SECRET` (secreto independiente y distinto a `JWT_SECRET`, mínimo 32 caracteres)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (administrador inicial creado de forma idempotente)

Opcionales: `FRONTEND_PORT` (default `3000`), `CORS_ALLOWED_ORIGINS`, `SEED_DEMO_DATA` (`false` en prod, `true` en staging si deseas datos de prueba con `DEMO_USER_PASSWORD`), `PLATFORM_FEE_RATE`, `FEATURED_LOT_FEE_MXN`, `COOKIE_SECURE`.

## Probar despliegue en local (simulando Jenkins)

```bash
cp .env.example .env.deploy.local
docker compose --env-file .env.deploy.local -f docker-compose.yml -p lotegrid-local config
docker compose --env-file .env.deploy.local -f docker-compose.yml -p lotegrid-local up -d --build
docker compose --env-file .env.deploy.local -f docker-compose.yml -p lotegrid-local ps
```

Abre `http://localhost:3000`. Para detener conservando la base de datos usa `down` (nunca `down -v`).

## Desarrollo local rápido (sin Docker)

```powershell
# Arranca backend (perfil por defecto dev,h2 con DataInitializer) y frontend Vite
.\start-lotegrid.ps1
```

O con PostgreSQL en Docker:

```bash
docker compose up -d db
cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```
