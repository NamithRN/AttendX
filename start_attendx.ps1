# ATTENDX — One-Click Windows Launcher (Dev or Production Mode)
param(
    [switch]$Dev
)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvPython = Join-Path $Root "backend\.venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "Virtual environment not found. Running setup_windows.ps1 first..." -ForegroundColor Yellow
    & (Join-Path $Root "setup_windows.ps1")
}

Write-Host "Starting ATTENDX FastAPI Backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
$BackendCmd = "Set-Location '$Root\backend'; & '$VenvPython' -m uvicorn app.main:app --host 127.0.0.1 --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $BackendCmd

if ($Dev) {
    Write-Host "Starting Vite Frontend Dev Server on http://127.0.0.1:5173 ..." -ForegroundColor Cyan
    $FrontendCmd = "Set-Location '$Root\frontend'; npm run dev"
    Start-Process powershell -ArgumentList "-NoExit", "-Command", $FrontendCmd
    Start-Sleep -Seconds 3
    Start-Process "http://127.0.0.1:5173"
} else {
    Start-Sleep -Seconds 2
    Write-Host "Opening ATTENDX at http://127.0.0.1:8000 (serving built frontend + API)..." -ForegroundColor Green
    Start-Process "http://127.0.0.1:8000"
}
