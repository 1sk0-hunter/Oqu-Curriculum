# OquPulse — One-click Windows PowerShell launcher for Backend (FastAPI) + Frontend (Vite)
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$PythonExe = Join-Path $RepoRoot ".venv\Scripts\python.exe"

if (-not (Test-Path $PythonExe)) {
    Write-Error "Virtual environment not found at $PythonExe. Run: uv venv --python 3.12 .venv; uv pip install --python .venv\Scripts\python.exe -e 'backend[dev]'"
    exit 1
}

Write-Host "Starting OquPulse FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$RepoRoot\backend'; & '$PythonExe' -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

Write-Host "Starting OquPulse Vite frontend on http://127.0.0.1:5173 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$RepoRoot\frontend'; npm run dev"
