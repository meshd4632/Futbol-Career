@echo off
cd /d "%~dp0"

if not exist "dist\index.html" (
  echo Building Futbol FC...
  call npm run build
  if errorlevel 1 (
    echo Build failed.
    pause
    exit /b 1
  )
)

netstat -ano | findstr ":4173 " | findstr "LISTENING" >nul 2>&1
if errorlevel 1 (
  start "Futbol FC Server" /min cmd /c "npm run preview -- --port 4173 --strictPort"
  timeout /t 2 /nobreak >nul
)

start "" "http://localhost:4173"
