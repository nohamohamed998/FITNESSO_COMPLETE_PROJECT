@echo off
setlocal
cd /d "%~dp0"
REM Unmodified stable AI main.py; isolate from incompatible global OpenTelemetry hooks.
set "PYTHONPATH="
set "PYTHONHOME="
set "OTEL_SDK_DISABLED=true"
set "OTEL_PYTHON_DISABLED_INSTRUMENTATIONS=asgi,fastapi"
set "PYTHONNOUSERSITE=1"
if not exist ".venv_fitnesso_stable\Scripts\python.exe" (
 py -m venv .venv_fitnesso_stable
 if errorlevel 1 (echo Could not create isolated Python environment.& pause & exit /b 1)
)
".venv_fitnesso_stable\Scripts\python.exe" -I -m pip show fastapi >nul 2>&1
if errorlevel 1 (
 ".venv_fitnesso_stable\Scripts\python.exe" -I -m pip install -r requirements.txt
 if errorlevel 1 (echo Could not install AI dependencies.& pause & exit /b 1)
)
".venv_fitnesso_stable\Scripts\python.exe" -I -m uvicorn main:app --app-dir . --host 127.0.0.1 --port 8001
pause
