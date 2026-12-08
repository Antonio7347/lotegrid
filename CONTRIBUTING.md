# Guía de contribución — LoteGrid

Este documento describe el flujo de Git, convenciones de commits y reglas de despliegue de **LoteGrid**.

## 1. Ramas permanentes

Todas las ramas permanentes nacen de `main`:

| Rama      | Propósito                                                                                           |
| --------- | --------------------------------------------------------------------------------------------------- |
| `main`    | Base fija. Después del commit inicial no se hace commit, merge ni push directo sobre ella.          |
| `develop` | Integración. Es la rama por defecto de desarrollo y el destino de todas las ramas de trabajo.       |
| `test`    | Validación y staging. Jenkins construye, prueba y despliega desde aquí. Solo recibe desde `develop`.|
| `prod`    | Producción. Solo recibe merge desde `test` al cerrar el release (`v1.0.0`).                         |

Flujo obligatorio: `rama de trabajo` -> `develop` -> `test` -> `prod`.

## 2. Ramas de trabajo

Todas las ramas de trabajo salen de `develop` usando estos prefijos:

- `feature/<alcance>-<descripción>`
- `fix/<alcance>-<descripción>`
- `chore/<alcance>-<descripción>`
- `refactor/<alcance>-<descripción>`
- `docs/<descripción>`
- `tests/<alcance>-<descripción>`

Única excepción: `hotfix/...`, que nace de `prod`.

No se usa el prefijo `test/` porque entra en conflicto con la rama permanente `test`.

Alcances válidos: `api`, `web`, `db`, `infra`.

Ejemplos: `feature/api-auth-rbac`, `feature/api-double-entry-ledger`, `feature/web-feed-pool-detail`.

## 3. Commits (Conventional Commits)

Formato obligatorio:

```text
tipo(alcance): descripción en imperativo
```

Tipos permitidos: `feat`, `fix`, `refactor`, `test`, `chore`, `docs`, `perf`, `build`, `ci`.

## 4. Estrategia de merge

| Origen -> Destino           | Estrategia                |
| --------------------------- | ------------------------- |
| Rama de trabajo -> `develop`| Squash merge              |
| `develop` -> `test`         | Merge commit (`--no-ff`)  |
| `test` -> `prod`            | Merge commit (`--no-ff`)  |

## 5. Cierre de etapa y tags

Para cerrar una etapa:

1. Abrir PR / merge `--no-ff` de `develop` a `test`.
2. Verificar pipeline de Jenkins en verde sobre `test`.
3. Etiquetar el commit en `test` (`v0.1.0`, `v0.2.0`, `v0.3.0`, `v0.4.0`, `v0.5.0`, `v0.9.0`).

El release final `v1.0.0` se etiqueta en `prod` tras validar `test`. El detalle está en [docs/stages.md](docs/stages.md).

## 6. Comandos de verificación

| Ámbito   | Comando                                           |
| -------- | ------------------------------------------------- |
| Backend  | `cd backend && ./mvnw -B verify`                  |
| Frontend | `cd frontend && npm run lint && npm run build`    |
| Stack    | `docker compose --project-directory infra --env-file infra/.env.deploy.local -f infra/docker-compose.yml up -d --build` |
