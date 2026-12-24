@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

if "%~1"=="" (
  echo Drag the folder of the old world onto this file. See README.md.
  echo Arraste a pasta do mundo antigo para cima deste arquivo. Veja LEIAME.md.
  goto end
)

set "WORLD=%~1"
set "RUNNER="
for %%P in (
  "%FOUNDRY_PROGRAM%"
  "%LOCALAPPDATA%\Programs\Foundry Virtual Tabletop\Foundry Virtual Tabletop.exe"
  "%ProgramFiles%\Foundry Virtual Tabletop\Foundry Virtual Tabletop.exe"
) do if not defined RUNNER if exist "%%~P" set "RUNNER=%%~P"
if defined RUNNER set "ELECTRON_RUN_AS_NODE=1"
if not defined RUNNER for %%N in (node.exe) do if not "%%~$PATH:N"=="" set "RUNNER=%%~$PATH:N"
if not defined RUNNER (
  echo Neither Foundry nor Node was found. Set FOUNDRY_PROGRAM to the full path of Foundry's program file. See README.md.
  echo Nem o Foundry nem o Node foram encontrados. Veja LEIAME.md.
  goto end
)

echo Converting... / Convertendo...
"%RUNNER%" "program\tools\convert-world\index.mjs" "%WORLD%" "%~dp0converted\%~n1" > "last-run.txt" 2>&1
type "last-run.txt"

:end
echo.
if not defined NO_PAUSE pause
