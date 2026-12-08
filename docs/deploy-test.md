# Despliegue en la EC2 compartida (Docker Compose + Jenkins)

El pipeline `infra/Jenkinsfile` despliega **LoteGrid** en la EC2 compartida del equipo (`https://vaoint.duckdns.org`) para las ramas **`test`** (`/lotegrid-test/`) y **`prod`** (`/lotegrid/`). Verifica el backend (JUnit 5 + MockMvc con H2 en modo MySQL) y el frontend (ESLint + TypeScript estricto + Vite build con `VITE_BASE`), reconstruye las imágenes Docker y levanta `backend` y `frontend` conectados a las redes externas `db-net` (MySQL 8.4 compartido) y `proxy-net` (nginx HTTPS compartido), sin publicar puertos en el host.

## Arquitectura en la EC2 compartida

- **Proxy HTTPS compartido (`proxy`, red `proxy-net`):** termina TLS en `https://vaoint.duckdns.org`, retira el prefijo `/lotegrid-test/` o `/lotegrid/` y reenvía al contenedor `lotegrid-frontend-test` o `lotegrid-frontend-prod` (incluyendo WebSocket STOMP y `proxy_cookie_path` para la cookie de refresh).
- **Base de datos compartida (`mysql`, red `db-net`):** MySQL 8.4 con `utf8mb4` / `utf8mb4_0900_ai_ci` y binlog desactivado. Existen bases y usuarios separados por ambiente (`lotegrid_test` y `lotegrid_prod`). El proyecto no levanta contenedor de base de datos propio en la EC2.
- **Puertos:** ningún contenedor de LoteGrid publica puertos en el host.

## Archivos clave

| Archivo | Propósito |
| --- | --- |
| `backend/Dockerfile` | Compila el JAR con Maven (Java 21) y lo ejecuta con usuario sin privilegios (`lotegrid`). |
| `frontend/Dockerfile` | Recibe `VITE_BASE`, `VITE_API_URL`, `VITE_WS_URL` y `VITE_ENABLE_DEMO_ACCOUNTS`, construye `dist/` con Node 22 y lo sirve con Nginx Alpine. |
| `frontend/nginx.conf` | SPA fallback, proxy dinámico hacia `backend:8080` para `/api/`, `/actuator/` y `/ws` (STOMP WebSockets) y caché inmutable en `/assets/`. |
| `infra/docker-compose.yml` | Servicios `backend` (`default` + `db-net`) y `frontend` (`default` + `proxy-net`), parametrizados con `APP_ENV`, sin puertos ni servicio de BD propio. |
| `infra/docker-compose.override.yml` | Solo se carga en desarrollo local (`docker compose --project-directory infra ...`); levanta un MySQL 8.4 local en `DB_PORT` (`3306`) y expone el backend en `BACKEND_PORT` (`8080`). |
| `infra/.env.example` | Plantilla de variables `DB_*`, JWT, HMAC, CORS y parámetros comerciales (sin secretos reales). |
| `backend/src/main/resources/application-prod.yml` | Configuración MySQL 8.4 (`com.mysql.cj.jdbc.Driver`) + Flyway `V1__init.sql` + secretos obligatorios por variables de entorno. |
| `infra/Jenkinsfile` | Pipeline único compartido por los jobs `lotegrid-test` y `lotegrid-prod` (Script Path: `infra/Jenkinsfile`). |

## Jobs y credenciales en Jenkins

1. En Jenkins (host de la EC2, con JDK 21, Node 24 y Docker), crea dos Pipeline jobs con **Script Path** = `infra/Jenkinsfile`:
   - `lotegrid-test` → rama `*/test`
   - `lotegrid-prod` → rama `*/prod`
2. En **Manage Jenkins -> Credentials -> System -> Global credentials -> Add Credentials** (Kind: **Secret file**):
   - ID: `lotegrid-test-env` (para la rama `test`)
   - ID: `lotegrid-prod-env` (para la rama `prod`)

Variables obligatorias en cada archivo Secret file (genera llaves con `openssl rand -base64 48`):
- `DB_NAME`, `DB_USER`, `DB_PASSWORD`
- `JWT_SECRET` (mínimo 32 caracteres / Base64 256 bits)
- `VOUCHER_HMAC_SECRET` (secreto independiente y distinto a `JWT_SECRET`, mínimo 32 caracteres)
- `CORS_ALLOWED_ORIGINS` (`https://vaoint.duckdns.org`)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (administrador inicial creado de forma idempotente)

Opcionales: `COOKIE_SECURE` (`true` en HTTPS), `SEED_DEMO_DATA` (`false` en prod; `true` en test si deseas datos demo junto a `DEMO_USER_PASSWORD` y `VITE_ENABLE_DEMO_ACCOUNTS`), `JAVA_OPTS` (`-Xmx256m -Xss512k -XX:+UseSerialGC`), `PLATFORM_FEE_RATE`, `FEATURED_LOT_FEE_MXN`.

## Probar despliegue en local (simulando Jenkins)

```bash
docker network create proxy-net || true
docker network create db-net || true
cp infra/.env.example infra/.env.deploy.local
# Completa DB_PASSWORD, JWT_SECRET y VOUCHER_HMAC_SECRET en infra/.env.deploy.local
docker compose --env-file infra/.env.deploy.local -f infra/docker-compose.yml -p lotegrid-local config
docker compose --env-file infra/.env.deploy.local -f infra/docker-compose.yml -p lotegrid-local up -d --build
```

## Desarrollo local con MySQL 8.4 en Docker

```bash
cp infra/.env.example infra/.env
# Completa DB_PASSWORD, DB_ROOT_PASSWORD, JWT_SECRET y VOUCHER_HMAC_SECRET
docker compose --project-directory infra up -d mysql
cd backend
SPRING_PROFILES_ACTIVE=prod DB_HOST=localhost DB_NAME=lotegrid_db DB_USER=lotegrid_user \
  DB_PASSWORD=<tu_password> JWT_SECRET=<...> VOUCHER_HMAC_SECRET=<...> ./mvnw spring-boot:run
```

Al terminar, detén con `docker compose --project-directory infra down` (usa `down -v` solo si deseas borrar el volumen local de pruebas).

## Desarrollo local rápido (sin Docker)

```powershell
# Arranca backend (perfil por defecto dev,h2 en modo MySQL con DataInitializer) y frontend Vite
.\start-lotegrid.ps1
```
