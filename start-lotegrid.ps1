# Arranca LoteGrid completo en desarrollo local (Backend Spring Boot perfil dev,h2 en modo MySQL + Frontend Vite)
# Para probar contra MySQL 8.4 en Docker usa: docker compose --project-directory infra up -d mysql
$ErrorActionPreference = "Stop"

$jdkPath = "C:\Users\Joseb\.jdks\openjdk-27.0.1.0.3"
if (Test-Path $jdkPath) {
    $env:JAVA_HOME = $jdkPath
}

Write-Host "Iniciando Backend LoteGrid (http://localhost:8080)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\backend'; if (Test-Path '$jdkPath') { `$env:JAVA_HOME = '$jdkPath' }; .\mvnw.cmd spring-boot:run"

Write-Host "Iniciando Frontend LoteGrid (http://localhost:3000)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\frontend'; npm run dev"

Write-Host "LoteGrid listo en http://localhost:3000 (Swagger: http://localhost:8080/swagger-ui.html)" -ForegroundColor Green
