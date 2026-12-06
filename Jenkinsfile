// CI y despliegue automático de la rama test: compila, prueba y redespliega con Docker Compose.
// La rama prod recibe release desde test al cerrar Etapa 6.
pipeline {
    agent any

    options {
        timestamps()
        timeout(time: 30, unit: 'MINUTES')
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    environment {
        CI = 'true'
        COMPOSE_PROJECT_NAME = 'lotegrid-test'
        COMPOSE_FILE = 'docker-compose.yml'
        APP_TAG = 'test'
        // Credencial tipo Secret file en Jenkins con el contenido de .env.example relleno.
        ENV_FILE = credentials('lotegrid-test-env')
    }

    stages {
        stage('Tooling check') {
            when { expression { !env.BRANCH_NAME || env.BRANCH_NAME == 'test' } }
            steps {
                sh '''
                    java -version
                    node -v
                    npm -v
                    docker version
                '''
            }
        }

        stage('Backend') {
            when { expression { !env.BRANCH_NAME || env.BRANCH_NAME == 'test' } }
            steps {
                dir('backend') {
                    sh 'chmod +x mvnw && ./mvnw -B verify'
                }
            }
            post {
                always {
                    junit allowEmptyResults: true, testResults: 'backend/target/surefire-reports/*.xml'
                }
            }
        }

        stage('Frontend') {
            when { expression { !env.BRANCH_NAME || env.BRANCH_NAME == 'test' } }
            steps {
                dir('frontend') {
                    sh 'npm ci'
                    sh 'npm run lint'
                    sh 'npm run build'
                }
            }
        }

        stage('Stop services') {
            when { expression { !env.BRANCH_NAME || env.BRANCH_NAME == 'test' } }
            steps {
                // Nunca usar -v para conservar la base de datos PostgreSQL entre despliegues.
                sh 'docker compose -p ${COMPOSE_PROJECT_NAME} -f ${COMPOSE_FILE} --env-file ${ENV_FILE} down || true'
            }
        }

        stage('Remove old images') {
            when { expression { !env.BRANCH_NAME || env.BRANCH_NAME == 'test' } }
            steps {
                sh '''
                    compose() { docker compose -p ${COMPOSE_PROJECT_NAME} -f ${COMPOSE_FILE} --env-file ${ENV_FILE} "$@"; }
                    for image in $(compose config --images | grep '^lotegrid-' || true); do
                        docker rmi "$image" || true
                    done
                '''
            }
        }

        stage('Build images') {
            when { expression { !env.BRANCH_NAME || env.BRANCH_NAME == 'test' } }
            steps {
                sh 'docker compose -p ${COMPOSE_PROJECT_NAME} -f ${COMPOSE_FILE} --env-file ${ENV_FILE} build --no-cache'
            }
        }

        stage('Start services') {
            when { expression { !env.BRANCH_NAME || env.BRANCH_NAME == 'test' } }
            steps {
                sh 'docker compose -p ${COMPOSE_PROJECT_NAME} -f ${COMPOSE_FILE} --env-file ${ENV_FILE} up -d --force-recreate'
            }
        }

        stage('Verify deployment') {
            when { expression { !env.BRANCH_NAME || env.BRANCH_NAME == 'test' } }
            steps {
                sh '''
                    compose() { docker compose -p ${COMPOSE_PROJECT_NAME} -f ${COMPOSE_FILE} --env-file ${ENV_FILE} "$@"; }
                    PORT=$(grep -E '^FRONTEND_PORT=' "$ENV_FILE" | tail -n 1 | cut -d= -f2 | tr -d '\\r')
                    PORT=${PORT:-3000}
                    ok=0
                    for i in $(seq 1 36); do
                        health=$(compose ps backend --format '{{.Health}}' || true)
                        code=$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:${PORT}/" || true)
                        if [ "$health" = "healthy" ] && [ "$code" = "200" ]; then
                            ok=1
                            break
                        fi
                        echo "Waiting (${i}/36): backend=${health:-n/a} frontend=${code}"
                        sleep 5
                    done
                    if [ "$ok" != "1" ]; then
                        echo "Deployment not healthy after 3 minutes. Last backend logs:"
                        compose logs --tail 100 backend || true
                        exit 1
                    fi
                    echo "Backend healthy and frontend responding HTTP 200 on port ${PORT}"
                '''
            }
        }
    }

    post {
        success {
            echo 'LoteGrid test branch deployed successfully.'
        }
        failure {
            echo 'Pipeline failed. Service status and recent logs:'
            sh 'docker compose -p ${COMPOSE_PROJECT_NAME} -f ${COMPOSE_FILE} --env-file ${ENV_FILE} ps || true'
            sh 'docker compose -p ${COMPOSE_PROJECT_NAME} -f ${COMPOSE_FILE} --env-file ${ENV_FILE} logs --tail 80 || true'
        }
    }
}
