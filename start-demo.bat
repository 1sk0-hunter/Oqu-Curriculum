@echo off
setlocal
set "ROOT=%~dp0"

echo ==================================================
echo   OquPulse - Data-Driven Curriculum Copilot
echo ==================================================

if exist "%ROOT%.env" goto :check_venv
if not exist "%ROOT%.env.example" goto :check_venv
copy /Y "%ROOT%.env.example" "%ROOT%.env" >nul
echo [INFO] Created .env from .env.example - Offline Demo Shield active.

:check_venv
if exist "%ROOT%.venv\Scripts\python.exe" goto :check_frontend
echo [SETUP] Creating Python 3.12 virtual environment via uv...
uv venv --python 3.12 "%ROOT%.venv"
if errorlevel 1 goto :err_venv
uv pip install --python "%ROOT%.venv\Scripts\python.exe" -e "%ROOT%backend[dev]"
if errorlevel 1 goto :err_pip

:check_frontend
if exist "%ROOT%frontend\node_modules" goto :launch
echo [SETUP] Installing frontend npm dependencies...
pushd "%ROOT%frontend"
call npm install
if errorlevel 1 goto :err_npm
popd

:launch
echo [START] Launching FastAPI Backend on http://127.0.0.1:8000 ...
start "OquPulse Backend :8000" /D "%ROOT%backend" cmd /k "..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

echo [START] Launching Vite Frontend on http://127.0.0.1:5173 ...
start "OquPulse Frontend :5173" /D "%ROOT%frontend" cmd /k "npm run dev"

if /I "%~1"=="--no-browser" goto :done
echo [WAIT] Waiting for backend on port 8000...
timeout /t 5 /nobreak >nul
echo [OPEN] Opening http://127.0.0.1:5173 in browser...
start "" "http://127.0.0.1:5173"

:done
echo [OK] OquPulse servers started.
exit /b 0

:err_venv
echo [ERROR] Failed to create .venv via uv. Check uv installation.
pause
exit /b 1

:err_pip
echo [ERROR] Failed to install backend Python packages.
pause
exit /b 1

:err_npm
popd
echo [ERROR] Failed to run npm install in frontend.
pause
exit /b 1
