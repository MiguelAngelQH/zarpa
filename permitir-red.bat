@echo off
rem Permite que el celular llegue a la computadora: solo puerto 8443 y solo desde la red local.
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
netsh advfirewall firewall delete rule name="Control de la laptop" >nul 2>&1
netsh advfirewall firewall delete rule name="Zarpa" >nul 2>&1
netsh advfirewall firewall add rule name="Zarpa" dir=in action=allow protocol=TCP localport=8443 remoteip=localsubnet profile=any
pause