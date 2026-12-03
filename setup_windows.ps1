# ATTENDX — Windows Automated Setup Script
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

Write-Host "=== ATTENDX Classroom Attendance System — Windows Setup ===" -ForegroundColor Cyan

# Prefer Python 3.13 (verified onnxruntime + opencv-python wheels)
$PyLauncher = Get-Command py -ErrorAction SilentlyContinue
if ($PyLauncher) {
    $has313 = (& py -0p 2>$null | Select-String "3.13")
    if ($has313) {
        $PythonCmd = @("py", "-3.13")
    } else {
        $PythonCmd = @("py", "-3")
    }
} else {
    $PythonCmd = @("python")
}

Write-Host "[1/5] Creating Python virtual environment in backend\.venv..."
if (-not (Test-Path "backend\.venv\Scripts\python.exe")) {
    if ($PythonCmd.Length -eq 2) {
        & $PythonCmd[0] $PythonCmd[1] -m venv backend\.venv
    } else {
        & $PythonCmd[0] -m venv backend\.venv
    }
}

$VenvPython = Join-Path $Root "backend\.venv\Scripts\python.exe"

Write-Host "[2/5] Installing backend Python dependencies..."
& $VenvPython -m pip install --upgrade pip
& $VenvPython -m pip install -r backend\requirements.txt

Write-Host "[3/5] Downloading local ONNX models (YuNet + SFace)..."
& $VenvPython backend\models\download_models.py

Write-Host "[4/5] Initializing environment config & SQLite database..."
if (-not (Test-Path "backend\.env") -and (Test-Path ".env.example")) {
    Copy-Item ".env.example" "backend\.env"
}
& $VenvPython backend\init_db.py

Write-Host "[5/5] Installing frontend packages and building production bundle..."
Push-Location (Join-Path $Root "frontend")
npm install
npm run build
Pop-Location

Write-Host ""
Write-Host "ATTENDX setup complete!" -ForegroundColor Green
Write-Host "Run .\start_attendx.ps1 (or start_attendx.bat) to launch ATTENDX." -ForegroundColor Cyan
