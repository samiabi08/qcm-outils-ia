@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installe. Installe Node.js puis relance ce fichier.
  pause
  exit /b 1
)

start "" /b node server.js
timeout /t 2 /nobreak >nul
start "" http://localhost:3000
echo.
echo Le quiz est ouvert. Laisse cette fenetre ouverte pendant la partie.
echo L'adresse Wi-Fi a partager est affichee par le serveur ci-dessus.
pause
