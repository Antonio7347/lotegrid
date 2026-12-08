COMPOSE := docker compose --project-directory infra

.DEFAULT_GOAL := help

.PHONY: help db-up db-down run-back run-front test test-back test-front deploy-local

help: ## Lista los comandos disponibles
	@grep -E '^[a-zA-Z_-]+:.*## ' Makefile | awk 'BEGIN {FS = ":.*## "} {printf "  %-14s %s\n", $$1, $$2}'

db-up: ## Levanta solo MySQL 8.4 local (con override de puerto 3306)
	$(COMPOSE) up -d mysql

db-down: ## Detiene los servicios conservando volúmenes
	$(COMPOSE) down

run-back: ## Ejecuta el backend Spring Boot (perfil por defecto dev,h2)
	cd backend && ./mvnw spring-boot:run

run-front: ## Ejecuta el servidor de desarrollo Vite
	cd frontend && npm run dev

test: test-back test-front ## Corre pruebas completas de backend y frontend

test-back: ## Compila y ejecuta pruebas JUnit 5 + MockMvc
	cd backend && ./mvnw -B verify

test-front: ## Ejecuta ESLint, TypeScript strict y Vite build
	cd frontend && npm run lint && npm run build

deploy-local: ## Prueba el despliegue completo Docker Compose (requiere infra/.env.deploy.local)
	$(COMPOSE) --env-file infra/.env.deploy.local -f infra/docker-compose.yml -p lotegrid-local up -d --build
