$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$PythonExe = Join-Path $Root ".venv\Scripts\python.exe"

if (-not (Test-Path $PythonExe)) {
    Write-Host "ERROR: Virtualenv python.exe not found at $PythonExe" -ForegroundColor Red
    exit 1
}

Write-Host "Starting ChhotaShop Backend (port 8000) and Frontend (port 5173)..." -ForegroundColor Cyan

Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$BackendDir'; Write-Host 'ChhotaShop Backend -> http://localhost:8000/docs' -ForegroundColor Green; & '$PythonExe' -m uvicorn main:app --reload --port 8000"
)

Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$FrontendDir'; Write-Host 'ChhotaShop Frontend -> http://localhost:5173' -ForegroundColor Green; npm.cmd run dev"
)

Write-Host ""
Write-Host "Launched!" -ForegroundColor Green
Write-Host "  Frontend POS : http://localhost:5173"
Write-Host "  Backend API  : http://localhost:8000/api/health"
Write-Host "  Swagger Docs : http://localhost:8000/docs"
