# LoteGrid — Central de Compras Colectivas B2B

**LoteGrid** es una plataforma de compras colectivas B2B con descubrimiento social, motor de **precios escalonados dinámicos en tiempo real (WebSockets STOMP)**, empaquetado **First-Fit Decreasing (Bin-Packing)** con reparto proporcional de flete al centavo, **Vales QR firmados con HMAC-SHA256** y **Libro Contable de Escrow Inmutable de Partida Doble (`MXN`)**.

---

## Flujo de Git y Metodología

Seguimos un flujo estricto de 4 ramas permanentes (ver detalle completo en [CONTRIBUTING.md](CONTRIBUTING.md) y [docs/stages.md](docs/stages.md)):

- `main`: base fija con el commit inicial (no se hace commit ni push directo).
- `develop`: integración por funcionalidad (recibe ramas `feature/*`, `chore/*`, `fix/*`, `docs/*`).
- `test`: validación y despliegue automático con Jenkins + Docker Compose (recibe merges `--no-ff` desde `develop` + tags `v0.1.0`..`v0.9.0`).
- `prod`: producción (recibe merge `--no-ff` desde `test` al cerrar el release `v1.0.0`).

Guía completa de despliegue de `test` con Docker Compose y Jenkins: [docs/deploy-test.md](docs/deploy-test.md).

---

## Estructura del Monorepo

- `backend/` — Spring Boot 3.4 + Java 21 + Spring Security 6 (JWT + Refresh Cookie `HttpOnly`, 3 roles: `MERCHANT`, `SUPPLIER`, `ADMIN`) + JPA + Flyway PostgreSQL (`V1__init.sql`) + STOMP WebSockets + OpenAPI Swagger.
- `frontend/` — React 19 + Vite 6 + TypeScript (`strict: true`) + Tailwind CSS v4 + `motion/react` + `qrcode.react` + `@stomp/stompjs`.
- `docs/` — Etapas del proyecto (`stages.md`) y guía de despliegue (`deploy-test.md`).
- `docker-compose.yml` & `docker-compose.override.yml` — PostgreSQL 16 + Backend + Frontend Nginx.
- `Jenkinsfile` & `infra/jenkins/` — Pipeline CI/CD para la rama `test`.

---

## Seguridad y Variables de Entorno

- Este repositorio **no contiene secretos ni contraseñas reales**.
- En perfil `prod`, `JWT_SECRET`, `VOUCHER_HMAC_SECRET` y `POSTGRES_PASSWORD` son **obligatorios por variables de entorno** (el backend aplica validación *fail-fast* al arrancar y exige al menos 32 caracteres y llaves independientes).
- El administrador inicial se crea mediante `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
- Los datos demo (`DataInitializer`) están desactivados en `prod` (`SEED_DEMO_DATA=false`) y solo se activan explícitamente en desarrollo local o entornos de prueba mediante `SEED_DEMO_DATA=true` y `DEMO_USER_PASSWORD`.
- Genera secretos criptográficos con:
  ```bash
  openssl rand -base64 48
  ```

---

## Ejecución Rápida

### Local sin Docker (perfil por defecto `dev,h2`)
```powershell
# Opcional: define tu propia contraseña para las cuentas demo locales
$env:DEMO_USER_PASSWORD = "TuPasswordLocal123!"
.\start-lotegrid.ps1
```
Abre `http://localhost:3000` (Swagger en `http://localhost:8080/swagger-ui.html`).

### Docker Compose (PostgreSQL 16 + Flyway + Nginx)
```bash
cp .env.example .env.deploy.local
# Edita .env.deploy.local con secretos reales generados con openssl rand -base64 48
docker compose --env-file .env.deploy.local -f docker-compose.yml -p lotegrid-local up -d --build
```

---

## Verificación

```bash
# Backend (15 pruebas JUnit 5 + MockMvc)
cd backend && ./mvnw -B verify

# Frontend (ESLint + TypeScript strict + Vite build)
cd frontend && npm run lint && npm run build
```
