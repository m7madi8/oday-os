@echo off
setlocal EnableDelayedExpansion
set "ARGS="
:parse
if "%~1"=="" goto exec
set "ARG=%~1"
if /I "!ARG:~0,7!"=="--user=" (shift & goto parse)
if /I "!ARG:~0,11!"=="--password=" (shift & goto parse)
if /I "%~1"=="--user" (shift & shift & goto parse)
if /I "%~1"=="--password" (shift & shift & goto parse)
if /I "%~1"=="--host" (shift & shift & goto parse)
if /I "%~1"=="--port" (shift & shift & goto parse)
if /I "%~1"=="-u" (shift & shift & goto parse)
if /I "%~1"=="-p" (shift & shift & goto parse)
if /I "%~1"=="-h" (shift & shift & goto parse)
if /I "%~1"=="-P" (shift & shift & goto parse)
set "ARGS=!ARGS! %1"
shift
goto parse
:exec
docker exec -i oday-qa-audit-mysql mysqldump -uroot -pqa_root_local_only %ARGS%