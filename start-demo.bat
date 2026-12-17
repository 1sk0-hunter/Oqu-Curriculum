@echo off
setlocal
chcp 65001 >nul
set "ROOT=%~dp0"

echo ==================================================
echo   OquPulse - Data-Driven Curriculum Copilot
echo ==================================================

if not exist "%ROOT%.env" (
    if exist "%ROOT%.env.example" (
        copy /Y "%ROOT%.env.example" "%ROOT%.env" >nul
        echo [INFO] Создан .env из .env.example.
        echo [INFO] Сейчас работает Offline Demo Shield (для живого Gemini 2.5 Flash впишите GEMINI_API_KEY в .env).
    )
)

if not exist "%ROOT%.venv\Scripts\python.exe" (
    echo [SETUP] Создаю Python 3.12 окружение через uv...
    uv venv --python 3.12 "%ROOT%.venv"
    if errorlevel 1 (
        echo [ERROR] Не удалось создать .venv. Убедитесь, что установлен uv.
        pause
        exit /b 1
    )
    uv pip install --python "%ROOT%.venv\Scripts\python.exe" -e "%ROOT%backend[dev]"
    if errorlevel 1 (
        echo [ERROR] Не удалось установить Python-зависимости.
        pause
        exit /b 1
    )
)

if not exist "%ROOT%frontend\node_modules" (
    echo [SETUP] Устанавливаю npm-зависимости фронтенда...
    pushd "%ROOT%frontend"
    call npm install
    if errorlevel 1 (
        popd
        echo [ERROR] Ошибка npm install во frontend.
        pause
        exit /b 1
    )
    popd
)

echo [START] Запускаю FastAPI Backend на http://127.0.0.1:8000 ...
start "OquPulse Backend :8000" /D "%ROOT%backend" cmd /k ""%ROOT%.venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

echo [START] Запускаю Vite Frontend на http://127.0.0.1:5173 ...
start "OquPulse Frontend :5173" /D "%ROOT%frontend" cmd /k "npm run dev"

timeout /t 3 /nobreak >nul
echo [OPEN] Открываю браузер: http://127.0.0.1:5173
start "" "http://127.0.0.1:5173"
