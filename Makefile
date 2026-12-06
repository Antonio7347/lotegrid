COMPOSE := docker compose

.DEFAULT_GOAL := help

.PHONY: help db-up db-down run-back run-front test test-back test-front deploy-local

help: ## Lista los comandos disponibles
	@grep -E '^[a-zA-Z_-]+:.*## ' Makefile | awk 'BEGIN {FS = ":.*## "} {printf "  %-14s %s\n", $$1, $$2}'

db-up: ## Levanta solo PostgreSQL 16 local (con override de puerto 5432)
	$(COMPOSE) up -d db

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

deploy-local: ## Prueba el despliegue completo Docker Compose (requiere .env.deploy.local)
	$(COMPOSE) --env-file .env.deploy.local -f docker-compose.yml -p lotegrid-local up -d --build
