@echo off
rem Fork: rebuilds the desktop app from this checkout, for use after a `git pull`.
rem
rem   rebuild-desktop.bat          install dependencies and build
rem   rebuild-desktop.bat run      the same, then start the app
rem   rebuild-desktop.bat start    start the last build without rebuilding
rem
rem T3 Connect is left out of a source build unless the repo's .env names the Clerk and relay
rem ids, so this stops before building when they are missing.

setlocal EnableExtensions
cd /d "%~dp0"
if errorlevel 1 exit /b 1

rem Explorer closes the window when a double-clicked script ends, so wait for a key there.
set "PAUSE_AT_END="
echo %CMDCMDLINE% | findstr /I /C:" /c " >nul && set "PAUSE_AT_END=1"

set "CODE=0"
set "ELECTRON=%~dp0apps\desktop\node_modules\electron\dist\electron.exe"
set "ENTRY=%~dp0apps\desktop\dist-electron\main.cjs"

set "MODE=%~1"
if "%MODE%"=="" set "MODE=build"
if /i "%MODE%"=="build" goto :tools
if /i "%MODE%"=="run" goto :tools
if /i "%MODE%"=="start" goto :start
echo Usage: %~nx0 [run ^| start]
echo   no argument   install dependencies and build
echo   run           the same, then start the app
echo   start         start the last build without rebuilding
set "CODE=2"
goto :finish

:tools
where node >nul 2>&1
if errorlevel 1 goto :no_node
where pnpm >nul 2>&1
if errorlevel 1 goto :no_pnpm
for /f "delims=" %%v in ('node -v') do echo Node %%v
for /f "delims=" %%v in ('pnpm -v') do echo pnpm %%v

rem --- T3 Connect configuration ---------------------------------------------------------------
if exist ".env" goto :env_keys
if exist ".env.local" goto :env_keys
if not exist ".env.example" goto :no_env_example
copy /y ".env.example" ".env" >nul
if errorlevel 1 goto :env_copy_failed
echo [setup] No .env here, so one was created from .env.example. It holds the public
echo         T3 Connect ids that official builds use.

:env_keys
set "MISSING="
call :need T3CODE_CLERK_PUBLISHABLE_KEY
call :need T3CODE_CLERK_JWT_TEMPLATE
call :need T3CODE_CLERK_CLI_OAUTH_CLIENT_ID
call :need T3CODE_RELAY_URL
if defined MISSING goto :env_incomplete
echo [ok] .env has the T3 Connect settings.

call :detect_running
if defined RUNNING echo [note] T3 Code is running from this folder. The build can go ahead, but the app
if defined RUNNING echo        keeps using the old build until you close and reopen it.

echo.
echo [1/3] Installing dependencies...
call pnpm install --frozen-lockfile
if errorlevel 1 goto :install_failed

echo.
echo [2/3] Checking the Electron runtime...
call pnpm --filter @t3tools/desktop run ensure:electron
if errorlevel 1 goto :electron_failed

echo.
echo [3/3] Building the desktop app...
call pnpm build:desktop
if errorlevel 1 goto :build_failed

echo.
echo Build finished.
if /i "%MODE%"=="run" goto :start
echo Start it with: %~nx0 start
goto :finish

:start
if not exist "%ELECTRON%" goto :not_built
if not exist "%ENTRY%" goto :not_built
call :detect_running
if defined RUNNING goto :already_running
rem A shell that runs Electron as plain Node would open no window.
set "ELECTRON_RUN_AS_NODE="
start "" /D "%~dp0apps\desktop" "%ELECTRON%" "%ENTRY%"
echo T3 Code started.
goto :finish

rem --- Helpers --------------------------------------------------------------------------------
:need
if defined %~1 exit /b 0
findstr /R /B /C:"%~1=." ".env" ".env.local" >nul 2>&1
if not errorlevel 1 exit /b 0
set "MISSING=%MISSING% %~1"
exit /b 0

:detect_running
set "RUNNING="
powershell -NoProfile -ExecutionPolicy Bypass -Command "if (Get-Process -Name electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $env:ELECTRON }) { exit 1 }" >nul 2>&1
if errorlevel 1 set "RUNNING=1"
exit /b 0

rem --- Failures -------------------------------------------------------------------------------
:no_node
echo [error] Node.js is not on PATH. Install it from https://nodejs.org and run this again.
goto :fail

:no_pnpm
echo [error] pnpm is not on PATH. Install it with: npm install -g pnpm
goto :fail

:no_env_example
echo [error] Neither .env nor .env.example is here. Run this from the T3 Code checkout.
goto :fail

:env_copy_failed
echo [error] Could not create .env from .env.example.
goto :fail

:env_incomplete
echo [error] T3 Connect would be left out of this build. Not set in .env:
echo        %MISSING%
echo         Copy those lines from .env.example into .env, then run this again.
goto :fail

:install_failed
echo.
echo [error] Installing dependencies failed. If the error names a locked file or folder,
echo         close T3 Code and run this again.
goto :fail

:electron_failed
echo.
echo [error] The Electron runtime could not be installed.
goto :fail

:build_failed
echo.
echo [error] The build failed. The previous build may be partly overwritten.
goto :fail

:not_built
echo [error] No build found here. Run %~nx0 first.
goto :fail

:already_running
echo [note] T3 Code is already running from this folder. Close it, then run: %~nx0 start
goto :finish

:fail
set "CODE=1"

:finish
if defined PAUSE_AT_END pause
exit /b %CODE%
