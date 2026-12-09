# Etapas del proyecto — LoteGrid

| Etapa | Nombre                                     | Tag    | Rama destino | Estado    |
| ----- | ------------------------------------------ | ------ | ------------ | --------- |
| 0     | Setup monorepo, esquema Flyway e infra     | v0.1.0 | `test`       | Terminada |
| 1     | Auth JWT, RBAC (3 roles) y Escrow Ledger   | v0.2.0 | `test`       | Terminada |
| 2     | Lotes escalonados, Bin-Packing FFD y QR    | v0.3.0 | `test`       | Terminada |
| 3     | Gobernanza Admin, disputas y DataInitializer | v0.4.0 | `test`     | Terminada |
| 4     | Frontend React + Vite (7 vistas) y Motion  | v0.5.0 | `test`       | Terminada |
| 5     | Despliegue Docker Compose y Jenkins (`infra/Jenkinsfile`) | v0.9.0 | `test` | Terminada |
| 6     | Release a producción                       | v1.0.0 | `prod`       | Pendiente (PR `test` -> `prod`) |

> **Nota:** cada etapa se integra primero en `develop` desde ramas de funcionalidad (`feature/*`, `chore/*`, `docs/*`), luego pasa a `test` mediante merge commit (`--no-ff`) donde Jenkins valida y despliega. Al validar `test`, se abre PR `test` -> `prod` y se etiqueta `v1.0.0`.
