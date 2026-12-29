@echo off
title Zarpa
cd /d "%~dp0"
if not exist ".venv\listo" (
  echo Preparando por primera vez, tarda un momento...
  py -3 -m venv .venv || goto error
  ".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q --require-hashes -r requirements.txt || goto error
  echo ok> ".venv\listo"
)
start "" ".venv\Scripts\pythonw.exe" servidor.py %*
exit /b 0
:error
echo.
echo No se pudo iniciar. Revisa el mensaje de arriba.
pause
exit /b 1