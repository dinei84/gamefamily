@echo off
rem Duplo clique no Windows. Textos sem acento porque o cmd.exe le mal UTF-8 em arquivos .bat.
title GameFamily
cd /d "%~dp0"

if not exist "scripts\start.mjs" (
  echo.
  echo Faltam arquivos do GameFamily nesta pasta.
  echo Clique com o direito no ZIP baixado, escolha "Extrair tudo" e abra o iniciar.bat que aparecer na pasta nova.
  goto falhou
)

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo O GameFamily precisa do Node.js, um programa gratuito.
  echo Instale a LTS em https://nodejs.org e abra este arquivo de novo.
  goto falhou
)

node scripts\start.mjs %*
if not "%errorlevel%"=="0" goto falhou
exit /b 0

:falhou
echo.
pause
exit /b 1
